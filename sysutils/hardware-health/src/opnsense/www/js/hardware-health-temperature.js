export function temperatureDisplay(unit) {
    const fahrenheit = unit === 'fahrenheit';
    const symbol = fahrenheit ? '°F' : '°C';
    const fromCelsius = fahrenheit ? value => value * 9 / 5 + 32 : value => value;
    const toCelsius = fahrenheit ? value => (value * 5 - 160) / 9 : value => value;
    const decimal = new Intl.NumberFormat('en-US', {minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false});
    const formatValue = value => decimal.format(value) + ' ' + symbol;
    const format = value => formatValue(fromCelsius(value));
    const description = text => fahrenheit ? text
        .replace(/(-?\d+(?:\.\d+)?)\s+to\s+(-?\d+(?:\.\d+)?)\s*(?:°C|C\b)/g,
            (_, start, end) => format(Number(start)) + ' to ' + format(Number(end)))
        .replace(/(-?\d+(?:\.\d+)?)\s*(?:°C|C\b)/g, (_, value) => format(Number(value))) : text;
    return {symbol, fromCelsius, toCelsius, formatValue, format, description};
}
