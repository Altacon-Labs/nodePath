import './globals.css';
import {ToastProvider} from '@/components/Toasts';

export const metadata = {
  title: 'NodePath',
  description: 'Web3 Growth Intelligence Platform'
};

const themeInitScript = `(()=>{try{const k='nodepath-theme',s=localStorage.getItem(k),m=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=(s==='light'||s==='dark')?s:m;}catch{document.documentElement.dataset.theme='dark';}})();`;

export default function RootLayout({children}) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{__html: themeInitScript}} />
      </head>
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
