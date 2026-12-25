import '../tailwind.css';
import '../home.css';
import '../v2.css';
import '../theme-toggle.css';
import Script from 'next/script';
import Analytics from '../../components/Analytics';

export const metadata = { manifest: '/manifest.webmanifest' };

const THEME_INIT = "(function(){function sync(t){document.querySelectorAll('[data-theme-toggle]').forEach(function(b){var light=t==='light';b.setAttribute('aria-pressed',String(light));b.setAttribute('aria-label',light?'Switch to dark theme':'Switch to light theme')})}try{var t=localStorage.getItem('aj-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(_){}if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',function(){sync(document.documentElement.dataset.theme)})}else{sync(document.documentElement.dataset.theme)}document.addEventListener('click',function(e){var b=e.target&&e.target.closest?e.target.closest('[data-theme-toggle]'):null;if(!b)return;var d=document.documentElement,n=d.dataset.theme==='light'?'dark':'light';d.dataset.theme=n;sync(n);try{localStorage.setItem('aj-theme',n)}catch(_){}});})();";

export default function HomeLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
        <Script src="/data/company-logos.js" strategy="beforeInteractive" />
        <Script src="/app.js" strategy="afterInteractive" />
        <Analytics />
      </body>
    </html>
  );
}
