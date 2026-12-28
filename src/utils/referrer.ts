// Telegram ID пригласившего из payload вида id123. Саморефералы не считаются.
export const parseReferrerId = (payload: string | null | undefined, userId: string | number): number | null => {
    const match = payload?.match(/^id(\d{1,15})$/);
    if (!match) return null;

    const referrerId = Number(match[1]);
    return referrerId === Number(userId) ? null : referrerId;
};
