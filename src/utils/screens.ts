import { InlineKeyboard } from 'gramio';
import { getPlanById } from '../database/sub_plans.js';
import { getFreeTrial } from '../database/settings.js';
import { getUserSub } from '../database/user_sub.js';
import type { IUser } from '../database/types.js';
import { backKeyboard, importHappKeyboard } from '../keyboards/other.js';
import { allPlansData } from '../keyboards/sub-payment.js';
import { remnawave } from '../services/remnawave/index.js';
import { escapeHtml } from './escape-html.js';
import { daysText, formatDate } from './format.js';
import { GB, nextResetDate, trafficState } from './traffic-fields.js';


// Всё о подписке для главного меню и экрана подписки
const loadSubscription = async (userId: number) => {
    const [userSub] = await getUserSub(userId);
    if (!userSub) return null;

    // Недоступность панели не должна ломать меню
    const user = (await remnawave.getUserByUserId(userSub.rw_user_id).catch(() => undefined))?.response;
    const [plan] = await getPlanById(Number(userSub.sub_plan_id));
    const expire = user ? new Date(user.expireAt) : undefined;
    const days = expire ? Math.ceil((expire.getTime() - Date.now()) / 86_400_000) : 0;
    const active = !!expire && expire.getTime() > Date.now();

    let traffic = '';
    if (user && plan && plan.tag !== 'default' && active) {
        const state = trafficState(user, plan);
        if (state === 'out') {
            traffic = '🛑 <b>Трафик «Белые списки» закончился.</b> Докупите пакет или дождитесь сброса.';
        } else {
            traffic = `📶 Трафик: <code>${(user.userTraffic.usedTrafficBytes / GB).toFixed(1)} из ${(user.trafficLimitBytes / GB).toFixed(1)} ГБ</code>`;
            if (state === 'low') traffic += '\n⚠️ <b>Трафик скоро закончится.</b>';
        }
    }

    return { userSub, user, plan, expire, days, active, traffic };
};

export const mainMenuScreen = async (dbuser: IUser) => {
    const userId = Number(dbuser.id);
    const sub = await loadSubscription(userId);
    const lines: string[] = [];
    const keyboard = new InlineKeyboard();

    const trial = !!sub?.userSub.is_trial;
    const extend = () => trial ? 'sub_buy' : allPlansData.pack({ planId: Number(sub!.userSub.sub_plan_id) });

    if (!sub) {
        lines.push('👋 У вас пока нет подписки');
        if (!dbuser.trial_key) {
            const days = await getFreeTrial() ?? 3;
            keyboard.text(`Попробовать бесплатно (${daysText(days)})`, 'free_trial_info', { style: 'success', icon_custom_emoji_id: '5280852871015869270' }).row();
        }
        keyboard.text('Купить подписку', 'sub_buy', { icon_custom_emoji_id: '5280994261339253981' }).row()
            .text('Помощь', 'help', { icon_custom_emoji_id: '5280506082471488358' })
            .text('Информация', 'about_us', { icon_custom_emoji_id: '5283087654169128239' }).row()
            .text('Пригласить друга', 'affiliate_program', { icon_custom_emoji_id: '5280692209174229924' });
    } else {
        if (!sub.expire) lines.push('⚠️ Не удалось получить данные подписки, попробуйте позже');
        else if (sub.active) lines.push(`✅ ${trial ? 'Пробный период активен' : 'Подписка активна'} до <b>${formatDate(sub.expire)}</b> (${daysText(sub.days)})`);
        else lines.push(`❌ ${trial ? 'Пробный период закончился' : 'Подписка закончилась'} ${formatDate(sub.expire)}`);
        if (sub.plan) lines.push(`📋 Тариф: ${escapeHtml(sub.plan.name)}`);
        if (sub.traffic) lines.push(sub.traffic);

        if (sub.active) keyboard.text('Подключиться', 'connect', { style: 'success' }).row();
        keyboard.text(trial ? 'Выбрать тариф' : 'Продлить подписку', extend(), { icon_custom_emoji_id: '5280994261339253981', style: sub.active ? undefined : 'primary' }).row()
            .text('Моя подписка', 'user_sub', { icon_custom_emoji_id: '5280688652941310229' })
            .text('Помощь', 'help', { icon_custom_emoji_id: '5280506082471488358' }).row()
            .text('Пригласить друга', 'affiliate_program', { icon_custom_emoji_id: '5280692209174229924' })
            .text('Информация', 'about_us', { icon_custom_emoji_id: '5283087654169128239' });
    }

    if (dbuser.sale > 0) lines.push(`🏷 Ваша скидка: <code>${dbuser.sale}%</code>`);

    return { text: lines.join('\n'), reply_markup: keyboard };
};

export const subscriptionScreen = async (userId: number) => {
    const sub = await loadSubscription(userId);
    if (!sub) {
        return {
            text: '❗️ У вас нет активной подписки.\n\nПриобрести её можно в главном меню.',
            reply_markup: backKeyboard('main_menu')
        };
    }
    const { userSub, user, plan, expire, days, active, traffic } = sub;
    if (!user || !expire || !plan) {
        return { text: '❌ Не удалось получить данные подписки. Попробуйте позже.', reply_markup: backKeyboard('main_menu') };
    }

    const lines = [`📋 <b>${escapeHtml(plan.name)}</b> · ${active ? `до ${formatDate(expire)} (${daysText(days)})` : `закончилась ${formatDate(expire)}`}`];
    if (traffic) {
        const reset = nextResetDate().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
        lines.push(`${traffic}\n🔄 Сброс ${reset}`);
    }
    if (user.hwidDeviceLimit) lines.push(`📱 Лимит устройств: <code>${user.hwidDeviceLimit}</code>`);

    const keyboard = new InlineKeyboard();
    if (active) {
        keyboard.combine(importHappKeyboard(user.subscriptionUrl)).row()
            .copy('Скопировать ключ', user.subscriptionUrl, { style: 'success' }).row();
    }
    keyboard.text(userSub.is_trial ? 'Выбрать тариф' : 'Продлить', userSub.is_trial ? 'sub_buy' : allPlansData.pack({ planId: Number(userSub.sub_plan_id) }), { icon_custom_emoji_id: '5280612808113829539' }).row()
        .addIf(active && plan.tag !== 'default', InlineKeyboard.text('Докупить трафик', 'buy_traffic', { icon_custom_emoji_id: '5303011736872332979' }))
        .text('Мои устройства', 'user_hwid_devices', { icon_custom_emoji_id: '5280596985454309850' }).row()
        .text('Настройки', 'sub_settings', { icon_custom_emoji_id: '5314460569200276522' }).row()
        .combine(backKeyboard('main_menu'));

    return { text: lines.join('\n'), reply_markup: keyboard };
};

export const settingsScreen = async (userId: number) => {
    const [userSub] = await getUserSub(userId);
    if (!userSub) return subscriptionScreen(userId);
    const user = (await remnawave.getUserByUserId(userSub.rw_user_id).catch(() => undefined))?.response;

    const keyboard = new InlineKeyboard()
        .text('Сменить тариф', 'change_plan').row()
        .addIf(!userSub.is_limit_extended, InlineKeyboard.text('Расширить лимит устройств', 'extend_limit', { icon_custom_emoji_id: '5280618425931050474' }))
        .row();
    if (user) keyboard.webApp('Страница подписки', user.subscriptionUrl, { icon_custom_emoji_id: '5280778108520146173' }).row();

    return { text: '⚙️ Настройки подписки', reply_markup: keyboard.combine(backKeyboard('user_sub')) };
};
