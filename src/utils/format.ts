export const plural = (n: number, one: string, few: string, many: string) => {
    const a = Math.abs(n) % 100, b = a % 10;
    return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
};

export const daysText = (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
export const monthsText = (n: number) => `${n} ${plural(n, 'месяц', 'месяца', 'месяцев')}`;
export const formatDate = (date: Date) => date.toLocaleDateString('ru-RU');

export const priceLabel = (months: number, amount: string | number) =>
    `${monthsText(months)} — ${amount} ₽${months > 1 ? ` (${Math.round(Number(amount) / months)} ₽/мес)` : ''}`;
