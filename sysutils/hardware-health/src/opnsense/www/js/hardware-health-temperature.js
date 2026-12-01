export function temperatureDisplay(unit) {
    const fahrenheit = unit === 'fahrenheit';
    const symbol = fahrenheit ? '°F' : '°C';
    const fromCelsius = fahrenheit ? value => value * 9 / 5 + 32 : value => value;
    const toCelsius = fahrenheit ? value => (value * 5 - 160) / 9 : value => value;
    return {symbol, fromCelsius, toCelsius, format: value => fromCelsius(value).toFixed(1) + ' ' + symbol};
}
