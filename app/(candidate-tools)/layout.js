import '../fonts.css';
import '../job.css';
import '../v2.css';

export default function CandidateToolsLayout({ children }) {
  return (
    <html lang="en">
      <body className="aj-static">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {children}
      </body>
    </html>
  );
}
