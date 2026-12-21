const config = document.querySelector('script[src="/assets/jei/counts.js"]');
const cards = document.querySelectorAll('[data-jei-counts]');
const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const origin = config?.dataset.apiOrigin || (config?.hasAttribute('data-comments-demo') && local ? location.origin : '');

const text = document.documentElement.lang === 'tr'
  ? { comments: 'yorum', reactions: 'tepki' }
  : { comments: 'comments', reactions: 'reactions' };
const numbers = new Intl.NumberFormat(document.documentElement.lang);

async function showCounts() {
  try {
    const response = await fetch(new URL('/counts', origin), { credentials: 'omit' });
    if (!response.ok) return;
    const { counts } = await response.json();
    for (const element of cards) {
      const data = counts?.[element.dataset.jeiCounts];
      if (!data || !Number.isSafeInteger(data.commentCount) || !Array.isArray(data.reactions)) continue;
      const articleReactions = data.reactions.filter(item => item.target === 'article' && Number.isSafeInteger(item.count));
      const count = articleReactions.reduce((sum, item) => sum + item.count, 0);
      element.textContent = numbers.format(data.commentCount) + ' ' + text.comments +
        ' · ' + numbers.format(count) + ' ' + text.reactions;
      element.hidden = false;
    }
  } catch {
    // The archive remains readable if the optional comments service is unavailable.
  }
}
if (origin && cards.length) void showCounts();
