/**
 * Đoạn script chèn SDK Telegram khi có dấu hiệu đang chạy trong Telegram: tham số tgWebApp* lúc mở,
 * tham số SDK đã lưu (tải lại trang), cầu nối của app Android/desktop, hoặc nằm trong khung (Telegram Web).
 */
export const TELEGRAM_SDK_LOADER = `try{var s=sessionStorage.getItem('__telegram__initParams')||'';if(/tgWebApp/.test(location.hash+location.search+s)||window.TelegramWebviewProxy||(window.external&&'notify' in window.external)||window.parent!==window)document.write('<script src="https://telegram.org/js/telegram-web-app.js"><\\/script>')}catch(e){}`
