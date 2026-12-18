import { getCountries, getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js/max';

const { getName } = require('country-list');
const supportedCountries = new Set(getCountries());

function getFlag(countryCode) {
  return String.fromCodePoint(
    ...countryCode.split('').map((letter) => 127397 + letter.charCodeAt(0)),
  );
}

export const phoneCountries = getCountries()
  .map((countryCode) => ({
    code: countryCode,
    name: getName(countryCode) ?? countryCode,
    callingCode: `+${getCountryCallingCode(countryCode)}`,
    flag: getFlag(countryCode),
  }))
  .sort((left, right) => left.name.localeCompare(right.name));

export function getE164PhoneNumber(value, countryCode) {
  if (!value.trim() || !supportedCountries.has(countryCode)) return null;
  const parsed = parsePhoneNumberFromString(value, countryCode);
  return parsed?.isValid() ? parsed.number : null;
}

export function isE164PhoneNumber(value) {
  const parsed = parsePhoneNumberFromString(value);
  return parsed?.isValid() && parsed.number === value;
}
