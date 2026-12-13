import Head from 'next/head';
import type { GetStaticProps } from 'next';
import { OG_IMAGE, SITE, SITE_NAME } from '@/lib/site';

type Props = { shell: string; css: string; chrome: string };

const TITLE = 'AgentJobs — Verified AI Agent Engineering Jobs';
const DESC =
  'Direct ATS job index for engineers building AI agents, evals, and tool-use infrastructure. Free to browse, free to post.';
const OG_DESC =
  'Direct ATS roles building AI agents, evals, and tool-use infrastructure at LangChain, OpenAI, Anthropic, LiveKit, n8n, and more.';

export default function Home({ shell, css, chrome }: Props) {
  return (
    <>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={DESC} />
        <link rel="canonical" href={`${SITE}/`} />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={SITE_NAME} />
        <meta property="og:title" content={TITLE} />
        <meta property="og:description" content={OG_DESC} />
        <meta property="og:url" content={`${SITE}/`} />
        <meta property="og:image" content={OG_IMAGE} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={TITLE} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:site" content="@AIAgentUseCase" />
        <meta name="twitter:title" content={TITLE} />
        <meta name="twitter:description" content={DESC} />
        <meta name="twitter:image" content={OG_IMAGE} />
        <meta name="theme-color" content="#0b0d12" />
        <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
        <link
          rel="alternate icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%230b0d12'/%3E%3Crect x='0.75' y='0.75' width='30.5' height='30.5' rx='5.25' fill='none' stroke='%23edece8' stroke-opacity='0.2' stroke-width='1.5'/%3E%3Ctext x='15' y='21' font-family='Georgia,serif' font-size='14' font-weight='500' fill='%23edece8' text-anchor='middle'%3EAJ%3C/text%3E%3Ccircle cx='25.5' cy='7.5' r='2.25' fill='%233fb97e'/%3E%3C/svg%3E"
        />
        {/* Self-hosted latin fonts, declared in content/home.css. Preloading the
            two faces used above the fold removes the render-blocking Google
            Fonts request that previously cost ~1s of LCP on mobile. */}
        <link
          rel="preload"
          href="/fonts/newsreader.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/ibm-plex-sans.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <style dangerouslySetInnerHTML={{ __html: css }} />
        {/* Inlined: on mobile the extra stylesheet round trip cost ~230 ms of LCP. */}
        <style dangerouslySetInnerHTML={{ __html: chrome }} />
      </Head>
      <div dangerouslySetInnerHTML={{ __html: shell }} />
      <script src="/app.js" defer />
      <script src="/analytics.js" defer />
    </>
  );
}

export const getStaticProps: GetStaticProps<Props> = async () => {
  const { readAsset, readContent } = await import('@/lib/server');
  return {
    props: {
      shell: readContent('home.html'),
      css: readContent('home.css'),
      chrome: readAsset('agentjobs-v2.css'),
    },
  };
};
