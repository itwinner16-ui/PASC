export function formatTemperatureValue(value, unit) {
    const converted = unit === 'fahrenheit' ? (value * 9) / 5 + 32 : value;
    return Number.isInteger(converted) ? String(converted) : converted.toFixed(2);
}
export function getTemperatureUnitLabel(unit) {
    return unit === 'fahrenheit' ? '°F' : '°C';
}
