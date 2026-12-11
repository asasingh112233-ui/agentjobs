import Head from 'next/head';
import type { GetStaticProps } from 'next';

type Props = { shell: string; css: string };

export default function Privacy({ shell, css }: Props) {
  return (
    <>
      <Head>
        <title>Privacy — AgentJobs</title>
        <meta
          name="description"
          content="AgentJobs privacy: no accounts, no cookies, no tracking. What we don't collect and the one email path that exists."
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
    props: { shell: readContent('privacy.html'), css: readContent('privacy.css') },
  };
};
