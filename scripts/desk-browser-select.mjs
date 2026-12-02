const fieldFor = control => control.locator('xpath=ancestor::div[contains(concat(" ", normalize-space(@class), " "), " op-select ")][1]');

export async function selectDeskValue(control, value) {
  await control.waitFor({ state: 'visible' });
  const field = fieldFor(control);
  const index = await field.locator('select').evaluate((select, next) =>
    [...select.options].findIndex(option => option.value === next), String(value));
  if (index < 0) throw Error('Dropdown option does not exist: ' + value);
  await field.locator('.op-select__control').click();
  await control.page().getByRole('option').nth(index).click();
}

export async function readDeskValue(control) {
  await control.waitFor({ state: 'visible' });
  return fieldFor(control).locator('select').inputValue();
}
export async function readDeskOptions(control) {
  await control.waitFor({ state: 'visible' });
  return fieldFor(control).locator('select option').allTextContents();
}
