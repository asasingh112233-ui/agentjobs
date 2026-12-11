import './telegram.css';
import Script from 'next/script';

export default function TelegramLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <Script src="/telegram-app.js" strategy="afterInteractive" />
        {children}
      </body>
    </html>
  );
}
