import Head from 'next/head';
import type { GetStaticProps } from 'next';

type Props = { shell: string; css: string };

export default function Telegram({ shell, css }: Props) {
  return (
    <>
      <Head>
        <title>AgentJobs — AI Agent Jobs</title>
        <meta name="color-scheme" content="dark" />
        <script src="https://telegram.org/js/telegram-web-app.js" />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <link rel="stylesheet" href="agentjobs-v2.css" />
      </Head>
      <div dangerouslySetInnerHTML={{ __html: shell }} />
      <script src="/telegram-app.js" defer />
      <script src="/analytics.js" defer />
    </>
  );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const { readContent } = await import('@/lib/server');
  return {
    props: { shell: readContent('telegram.html'), css: readContent('telegram.css') },
  };
};
