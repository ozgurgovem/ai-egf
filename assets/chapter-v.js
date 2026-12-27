const prompt = document.querySelector('#chapter-v-starter-prompt');
const copyButton = document.querySelector('#chapter-v-copy');
const copyStatus = document.querySelector('#chapter-v-copy-status');

if (prompt && copyButton && copyStatus && navigator.clipboard?.writeText) {
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(prompt.textContent);
      copyStatus.textContent = copyButton.dataset.copied;
    } catch {
      copyStatus.textContent = copyButton.dataset.select;
      const range = document.createRange();
      range.selectNodeContents(prompt);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  });
}
