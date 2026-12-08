const VISIBLE_MS = 6000;

/** A short message with an optional action. A new message replaces the old one. */
export class Toast {
  private timer = 0;

  constructor(private readonly element: HTMLElement) {}

  show(message: string, action?: { label: string; run: () => void }): void {
    window.clearTimeout(this.timer);
    const text = document.createElement('span');
    text.textContent = message;
    this.element.replaceChildren(text);
    if (action) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = action.label;
      button.addEventListener('click', () => {
        this.hide();
        action.run();
      });
      this.element.append(button);
    }
    this.element.classList.add('is-visible');
    this.timer = window.setTimeout(() => this.hide(), VISIBLE_MS);
  }

  private hide(): void {
    window.clearTimeout(this.timer);
    this.element.classList.remove('is-visible');
    this.element.replaceChildren();
  }
}
