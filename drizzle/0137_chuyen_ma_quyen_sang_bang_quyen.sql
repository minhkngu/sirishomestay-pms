-- Quyền chỉ còn đọc từ bảng quyền của vai trò: chuyển mã cũ (quyền riêng, rồi quyền vai trò) trước khi bỏ cột.
-- Quyền cấp riêng còn sót thành vai trò riêng của từng người (quản trị viên đã đủ quyền nên bỏ qua).
WITH own AS (
  SELECT u.id AS user_id, gen_random_uuid() AS role_id, 'Riêng: ' || u.full_name || ' (' || left(u.id::text, 8) || ')' AS name,
    array_agg(p.permission) AS permissions
  FROM user_permissions p JOIN user_profiles u ON u.id = p.user_id
  WHERE NOT u.is_admin
  GROUP BY u.id, u.full_name
), made AS (
  INSERT INTO roles (id, name, permissions) SELECT role_id, name, permissions FROM own RETURNING id
)
INSERT INTO user_roles (user_id, role_id) SELECT own.user_id, made.id FROM own JOIN made ON made.id = own.role_id;
--> statement-breakpoint
-- Mỗi vai trò × bảng chưa có quy tắc: suy quy tắc từ mã đang giữ. Bảng đã lưu quy tắc giữ nguyên.
WITH slots (table_key, use_code, view_code, del_code, field_key) AS (
  VALUES
    ('tasks', 'tasks', NULL, NULL, 'create'),
    ('rooms', 'rooms', 'rooms_view', 'rooms_delete', NULL),
    ('facilities', 'facilities', 'facilities_view', NULL, NULL),
    ('customers', 'tenants', 'tenants_view', 'tenants_delete', NULL),
    ('contracts', 'contracts', 'contracts_view', 'contracts_delete', NULL),
    ('meters', 'meters', 'meters_view', 'meters_delete', NULL),
    ('invoices', 'invoices', 'invoices_view', 'invoices_delete', NULL),
    ('housekeeping', 'housekeeping', 'housekeeping_view', 'housekeeping_delete', 'schedule'),
    ('incidents', 'incidents', 'incidents_view', NULL, NULL),
    ('maintenance', 'maintenance', 'maintenance_view', 'maintenance_delete', NULL),
    ('assets', 'assets', 'assets_view', 'assets_delete', 'info'),
    ('assets', 'catalog', 'catalog_view', 'catalog_delete', 'catalog'),
    ('purchasing', 'purchasing', 'purchasing_view', 'purchasing_delete', NULL),
    ('contacts', 'contacts', 'contacts_view', 'contacts_delete', NULL),
    ('cashbook', 'cashbook', 'cashbook_view', 'cashbook_delete', NULL),
    ('operating_cash', 'short_term_cash', 'short_term_cash_view', 'short_term_cash_delete', NULL),
    ('hr_staff', 'hr', 'hr_view', NULL, NULL),
    ('hr_timesheet', 'hr_schedule', 'hr_schedule_view', NULL, 'schedule'),
    ('hr_timesheet', 'hr_attendance', 'hr_attendance_view', NULL, 'attendance'),
    ('hr_payroll', 'hr_payroll', 'hr_payroll_view', NULL, NULL),
    ('users', 'users', 'users_view', NULL, NULL),
    ('settings', 'settings', 'settings_view', NULL, NULL),
    ('templates', 'templates', 'templates_view', NULL, NULL),
    ('finance_cash', 'payments_pay', NULL, NULL, 'topup'),
    ('import', 'import', NULL, NULL, NULL),
    ('audit', 'audit', 'audit', NULL, NULL)
), guards (table_key, field_key) AS (
  VALUES ('rooms', 'info'), ('rooms', 'bulk'), ('rooms', 'lifecycle'), ('facilities', 'info'), ('facilities', 'lifecycle'), ('customers', 'profile'), ('contracts', 'lease'), ('contracts', 'occupants'), ('contracts', 'addenda'), ('contracts', 'handover'), ('meters', 'list'), ('meters', 'reading'), ('meters', 'history'), ('invoices', 'edit'), ('invoices', 'approve'), ('invoices', 'collect'), ('invoices', 'charges'), ('maintenance', 'plan'), ('contacts', 'name'), ('operating_cash', 'entries'), ('operating_cash', 'advance'), ('operating_cash', 'credit'), ('hr_staff', 'salary'), ('templates', 'documents'), ('templates', 'invoices')
), held AS (
  SELECT r.id AS role_id, s.table_key,
    bool_or(s.use_code = ANY (r.permissions)) AS edit,
    coalesce(bool_or(s.del_code = ANY (r.permissions)), false) AS removes
  FROM roles r CROSS JOIN slots s
  GROUP BY r.id, s.table_key
  HAVING bool_or(s.use_code = ANY (r.permissions) OR coalesce(s.view_code = ANY (r.permissions), false))
), added AS (
  INSERT INTO role_table_permissions (role_id, table_key, table_access, can_add, can_delete, edit_row_scope, view_row_scope)
  SELECT role_id, table_key, CASE WHEN edit THEN 'edit' ELSE 'view' END, edit, removes,
    CASE WHEN edit THEN 'facilities' ELSE 'none' END, 'editable_only'
  FROM held
  ON CONFLICT (role_id, table_key) DO NOTHING
  RETURNING role_id, table_key, table_access
)
INSERT INTO role_field_permissions (role_id, table_key, field_key, field_access)
SELECT a.role_id, a.table_key, g.field_key, a.table_access
FROM added a JOIN guards g ON g.table_key = a.table_key
WHERE NOT EXISTS (SELECT 1 FROM slots s WHERE s.table_key = g.table_key AND s.field_key = g.field_key)
UNION ALL
SELECT a.role_id, a.table_key, s.field_key,
  CASE WHEN s.use_code = ANY (r.permissions) THEN 'edit'
    WHEN s.view_code = ANY (r.permissions) THEN 'view' ELSE 'hidden' END
FROM added a JOIN slots s ON s.table_key = a.table_key AND s.field_key IS NOT NULL JOIN roles r ON r.id = a.role_id
ON CONFLICT DO NOTHING;
--> statement-breakpoint
-- Đề nghị chi: phạm vi dòng và ba cột chức năng.
WITH added AS (
  INSERT INTO role_table_permissions (role_id, table_key, table_access, can_add, edit_row_scope, view_row_scope, include_internal)
  SELECT id, 'payment_requests', CASE WHEN 'payments' = ANY (permissions) THEN 'edit' ELSE 'view' END,
    'payments' = ANY (permissions), CASE WHEN 'payments' = ANY (permissions) THEN 'facilities' ELSE 'none' END,
    CASE WHEN permissions && ARRAY['payments', 'payments_view'] THEN 'facilities' ELSE 'own' END,
    'finance_internal' = ANY (permissions)
  FROM roles
  WHERE permissions && ARRAY['payments', 'payments_view', 'payments_pay', 'payments_direct', 'finance_internal']
  ON CONFLICT (role_id, table_key) DO NOTHING
  RETURNING role_id
)
INSERT INTO role_field_permissions (role_id, table_key, field_key, field_access)
SELECT r.id, 'payment_requests', f.field_key, CASE WHEN f.code = ANY (r.permissions) THEN 'edit' ELSE 'hidden' END
FROM added a JOIN roles r ON r.id = a.role_id
CROSS JOIN (VALUES ('paid', 'payments_pay'), ('direct', 'payments_direct'), ('internal', 'finance_internal')) AS f (field_key, code)
ON CONFLICT DO NOTHING;
