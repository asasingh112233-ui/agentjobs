import './telegram.css';
import Script from 'next/script';

const THEME_INIT = "(function(){try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}})();document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,t=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=t;try{localStorage.setItem('aj-theme',t)}catch(_){}});";

export default function TelegramLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <Script src="/telegram-app.js" strategy="afterInteractive" />
        {children}
      </body>
    </html>
  );
}
