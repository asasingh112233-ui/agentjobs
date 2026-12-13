import Document, { Html, Head, Main, NextScript, DocumentContext } from 'next/document';

type Props = {
  bodyClass: string;
  viewport: string;
};

/**
 * The v2 skin scopes layout from the body class (`.aj-home`, `.aj-static`,
 * `.aj-legal`, `.aj-telegram`, `.aj-error`), so the class is resolved from the
 * route at build time rather than added by client JS.
 */
class AgentJobsDocument extends Document<Props> {
  static async getInitialProps(ctx: DocumentContext) {
    const initialProps = await Document.getInitialProps(ctx);
    const route = ctx.pathname || '/';

    let bodyClass = 'aj-legal';
    if (route === '/') bodyClass = 'aj-home';
    else if (route.startsWith('/jobs')) bodyClass = 'aj-static';
    else if (route === '/telegram') bodyClass = 'aj-telegram';
    else if (route === '/404' || route === '/_error') bodyClass = 'aj-error';

    const viewport =
      route === '/telegram'
        ? 'width=device-width, initial-scale=1, viewport-fit=cover'
        : 'width=device-width, initial-scale=1';

    return { ...initialProps, bodyClass, viewport };
  }

  render() {
    return (
      <Html lang="en">
        <Head>
          <meta charSet="utf-8" />
          <meta name="viewport" content={this.props.viewport} />
        </Head>
        <body className={this.props.bodyClass}>
          <Main />
          <NextScript />
        </body>
      </Html>
    );
  }
}

export default AgentJobsDocument;
