import { sql } from 'drizzle-orm'
import { boolean, check, date, index, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import type { ContactChannel } from '@/domain/contact-channel'
import { facilities } from './facilities'

export const tenantKind = pgEnum('tenant_kind', ['foreign', 'vietnamese', 'company', 'unclassified'])

export const tenants = pgTable(
  'tenants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    kind: tenantKind('kind').notNull(),
    homeFacilityId: uuid('home_facility_id').references(() => facilities.id),
    /** Chỉ là gợi ý trùng, không còn là định danh: hai người có thể dùng chung một số. */
    phone: text('phone'),
    email: text('email'),
    /** Kênh nhắn tin ngoài số điện thoại (Zalo, OTA...) và nick/mã trên kênh đó. */
    contactChannel: text('contact_channel').$type<ContactChannel>(),
    contactHandle: text('contact_handle').notNull().default(''),
    note: text('note').notNull().default(''),
    fullName: text('full_name'),
    nationality: text('nationality'),
    passportNumber: text('passport_number'),
    passportExpiry: date('passport_expiry', { mode: 'string' }),
    visaType: text('visa_type'),
    visaExpiry: date('visa_expiry', { mode: 'string' }),
    idNumber: text('id_number'),
    idIssueDate: date('id_issue_date', { mode: 'string' }),
    idIssuePlace: text('id_issue_place'),
    dateOfBirth: date('date_of_birth', { mode: 'string' }),
    permanentAddress: text('permanent_address'),
    companyName: text('company_name'),
    taxCode: text('tax_code'),
    companyAddress: text('company_address'),
    representative: text('representative'),
    contactPerson: text('contact_person'),
    /** Hồ sơ tối thiểu (từ lượt ở) là needs_info; đủ để ký hợp đồng mới là complete. Loại unclassified luôn là needs_info (kiểm ở miền, không ở CHECK vì giá trị enum mới chưa dùng được cùng giao dịch migration). */
    profileStatus: text('profile_status').$type<'complete' | 'needs_info'>().notNull().default('complete'),
    isVisaFree: boolean('is_visa_free').notNull().default(false),
    /** Lưu trữ thay cho xoá khi hồ sơ còn liên kết lịch sử. */
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdVia: text('created_via').$type<'contract' | 'stay' | 'import' | 'backfill'>(),
    searchText: text('search_text').notNull().default(''),
    isDemo: boolean('is_demo').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('tenants_profile_status_check', sql`${t.profileStatus} in ('complete','needs_info')`),
    check(
      'tenants_individual_required',
      sql`${t.kind} = 'company' or (${t.fullName} is not null and (${t.profileStatus} = 'needs_info' or ${t.phone} is not null))`,
    ),
    check(
      'tenants_company_required',
      sql`${t.kind} <> 'company' or ${t.profileStatus} = 'needs_info' or (${t.companyName} is not null and ${t.taxCode} is not null)`,
    ),
    check(
      'tenants_foreign_required',
      sql`${t.kind} <> 'foreign' or ${t.profileStatus} = 'needs_info' or ${t.passportNumber} is not null`,
    ),
    check(
      'tenants_vietnamese_required',
      sql`${t.kind} <> 'vietnamese' or ${t.profileStatus} = 'needs_info' or ${t.idNumber} is not null`,
    ),
    index('tenants_phone_idx').on(t.phone),
    uniqueIndex('tenants_passport_unique')
      .on(t.passportNumber)
      .where(sql`${t.kind} = 'foreign'`),
    uniqueIndex('tenants_id_number_unique')
      .on(t.idNumber)
      .where(sql`${t.kind} = 'vietnamese'`),
    uniqueIndex('tenants_tax_code_unique')
      .on(t.taxCode)
      .where(sql`${t.kind} = 'company'`),
  ],
).enableRLS()
