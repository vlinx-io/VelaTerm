//! Custom non-native option selector for the mobile shell.
//! Replaces native `<select>` controls to keep rendering consistent across iOS WKWebView and Android WebView.

export interface CustomSelectControl {
  element: HTMLElement;
  input: HTMLInputElement;
  getValue: () => string;
  setValue: (next: string) => void;
  setOptions: (options: [string, string][], nextValue?: string) => void;
}

export function createCustomSelect({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: [string, string][];
  value: string;
  onChange?: (next: string) => void;
}): CustomSelectControl {
  const wrapper = document.createElement('div');
  wrapper.className = 'custom-select-field';

  const labelEl = document.createElement('span');
  labelEl.className = 'custom-select-label';
  labelEl.textContent = label;

  const hidden = document.createElement('input');
  hidden.type = 'hidden';
  hidden.name = name;
  hidden.value = value;

  const group = document.createElement('div');
  group.className = 'custom-select-group';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);

  let currentOptions = options;
  let currentValue = value;

  const renderButtons = () => {
    group.replaceChildren();
    for (const [optKey, optText] of currentOptions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = optKey === currentValue ? 'custom-select-option on' : 'custom-select-option';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', optKey === currentValue ? 'true' : 'false');
      btn.dataset.value = optKey;
      btn.textContent = optText;
      btn.onclick = () => {
        if (currentValue === optKey) return;
        currentValue = optKey;
        hidden.value = optKey;
        renderButtons();
        onChange?.(optKey);
      };
      group.append(btn);
    }
  };

  renderButtons();
  wrapper.append(labelEl, hidden, group);

  return {
    element: wrapper,
    input: hidden,
    getValue: () => currentValue,
    setValue: (next: string) => {
      currentValue = next;
      hidden.value = next;
      renderButtons();
    },
    setOptions: (nextOptions: [string, string][], nextValue?: string) => {
      currentOptions = nextOptions;
      if (nextValue !== undefined) {
        currentValue = nextValue;
        hidden.value = nextValue;
      } else if (!nextOptions.some(([k]) => k === currentValue) && nextOptions[0]) {
        currentValue = nextOptions[0][0];
        hidden.value = currentValue;
      }
      renderButtons();
    },
  };
}
