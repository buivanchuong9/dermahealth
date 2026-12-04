/** Scrolls to a message of the open thread and flashes it. */
export function jumpTo(seq: number) {
  const node = document.querySelector(`.chat-messages [data-seq="${seq}"]`);
  if (!node) return;
  node.scrollIntoView({ block: 'center', behavior: 'smooth' });
  node.classList.add('chat-bubble--found');
  window.setTimeout(() => node.classList.remove('chat-bubble--found'), 1500);
}
