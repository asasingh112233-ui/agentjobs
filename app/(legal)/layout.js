import '../v2.css';

export default function LegalLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-legal">
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        {children}
      </body>
    </html>
  );
}
