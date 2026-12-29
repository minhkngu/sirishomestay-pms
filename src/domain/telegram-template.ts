/** Telegram từ chối cả tin nếu có dấu < lạ, hoặc thẻ mở mà không đóng; chỉ nhận thẻ <b>, <i>, <u>. */
export function validTelegramTags(template: string): boolean {
  const open: string[] = []
  const rest = template.replace(/<(\/?)(b|i|u)>/g, (_, closing: string, tag: string) => {
    if (!closing) open.push(tag)
    else if (open.pop() !== tag) open.push('?')
    return ''
  })
  return !open.length && !rest.includes('<')
}

/** Độ dài tối đa của mẫu tin chờ duyệt trên một bước. */
export const WORKFLOW_TEMPLATE_MAX = 2000
