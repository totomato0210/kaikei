/** 要素を作る。文字は textContent 相当で入るため、入力された名前に記号があっても安全 */
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (typeof value === 'boolean') node.toggleAttribute(key, value);
    else node.setAttribute(key, value);
  }
  node.append(...children);
  return node;
}

export const button = (label, onclick, className = '') =>
  el('button', { type: 'button', class: className, onclick }, label);
