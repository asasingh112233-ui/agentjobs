// Above-the-fold email capture bar shared by /jobs/ and /jobs/page/[page].
// Rendered as plain HTML inside the board header block, directly before the
// first job card list; /public/subscribe.js enhances it.
export function subscribeBarHtml() {
  return '<form class="aj-subscribe" id="jobs-subscribe-form" data-subscribe-form action="/api/subscribe" method="post" novalidate>\n'
    + '<p class="aj-subscribe-copy"><strong>New verified agent roles, by email.</strong> One daily alert. Unsubscribe anytime.</p>\n'
    + '<div class="aj-subscribe-row">\n'
    + '<label class="aj-sr" for="subscribe-email">Email address</label>\n'
    + '<input id="subscribe-email" name="email" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="you@example.com" required />\n'
    + '<div class="aj-hp" hidden><label for="subscribe-website">Leave this blank</label><input id="subscribe-website" name="website" type="text" tabindex="-1" autocomplete="off" /></div>\n'
    + '<button type="submit">Subscribe</button>\n'
    + '</div>\n'
    + '<p class="aj-subscribe-status" data-subscribe-status role="status" aria-live="polite"></p>\n'
    + '</form>\n';
}
