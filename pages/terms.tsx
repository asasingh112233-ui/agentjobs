import Head from 'next/head';
import type { GetStaticProps } from 'next';

type Props = { shell: string; css: string };

export default function Terms({ shell, css }: Props) {
  return (
    <>
      <Head>
        <title>Terms — AgentJobs</title>
        <meta
          name="description"
          content="AgentJobs terms: the ledger is provided as-is, apply links go straight to employers, and curated listings are verified by hand without guarantees."
        />
        <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <link rel="stylesheet" href="agentjobs-v2.css" />
      </Head>
      <div dangerouslySetInnerHTML={{ __html: shell }} />
      <script src="/analytics.js" defer />
    </>
  );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const { readContent } = await import('@/lib/server');
  return {
    props: { shell: readContent('terms.html'), css: readContent('terms.css') },
  };
};
