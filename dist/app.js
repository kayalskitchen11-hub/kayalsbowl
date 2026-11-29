const dialog = document.querySelector('#subscription-dialog');
const form = document.querySelector('#subscription-form');
const fields = document.querySelector('#subscription-fields');
const success = document.querySelector('#subscription-success');
const successTitle = document.querySelector('#success-title');
const summary = document.querySelector('#plan-summary');
const errorMessage = document.querySelector('#form-error');
const storageKey = 'kayals-kitchen-plan';
let trigger;

function getSavedPlan() {
  try {
    return JSON.parse(localStorage.getItem(storageKey));
  } catch {
    return null;
  }
}

document.querySelectorAll('[data-subscribe]').forEach(button => {
  button.addEventListener('click', () => {
    trigger = button;
    const saved = getSavedPlan();
    form.reset();
    const savedProduct = Array.from(form.elements.product.options).some(option => option.value === saved?.product);
    form.elements.product.value = button.dataset.product || (savedProduct ? saved.product : 'duo');
    if (saved?.frequency === 'fortnightly') {
      form.elements.frequency.value = saved.frequency;
    }
    fields.hidden = false;
    success.hidden = true;
    errorMessage.hidden = true;
    dialog.setAttribute('aria-labelledby', 'dialog-title');
    dialog.showModal();
  });
});

form.addEventListener('submit', event => {
  event.preventDefault();
  const { product, frequency } = Object.fromEntries(new FormData(form));
  try {
    localStorage.setItem(storageKey, JSON.stringify({ product, frequency }));
  } catch {
    errorMessage.textContent = 'This browser couldn’t save your plan. Enable site storage and try again.';
    errorMessage.hidden = false;
    return;
  }

  const name = form.elements.product.selectedOptions[0].textContent;
  const interval = frequency === 'weekly' ? 'every week' : 'every other week';
  summary.textContent = `${name}, ${interval}.`;
  fields.hidden = true;
  success.hidden = false;
  dialog.setAttribute('aria-labelledby', 'success-title');
  successTitle.focus();
});

dialog.querySelectorAll('[data-close], .close-button').forEach(button => {
  button.addEventListener('click', () => dialog.close());
});

dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

dialog.addEventListener('close', () => trigger?.focus());
