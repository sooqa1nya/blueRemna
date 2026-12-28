import { FastifyInstance, FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
import type { components } from './types.js';
import { bot } from '../../bot.js';
import { urlKeyboard } from '../../keyboards/other.js';
import { supportKeyboard } from '../../keyboards/main.js';
import { findUser, setActive } from '../../database/users.js';
import { extendSubKeyboard } from '../../keyboards/sub-payment.js';
import { getUserSubRwId } from '../../database/user_sub.js';
import { remnawave } from './index.js';
import { getPlanById, getPlanByTag } from '../../database/sub_plans.js';
import { code, customEmoji, format, italic } from 'gramio';
import { isUnreachable } from '../../utils/is-unreachable.js';


type RemnawaveWebhookUserEventsDto = components['schemas']['RemnawaveWebhookUserEventsDto'];
type RemnawaveWebhookCrmEventsDto = components['schemas']['RemnawaveWebhookCrmEventsDto'];
type RemnawaveWebhookNodeEventsDto = components['schemas']['RemnawaveWebhookNodeEventsDto'];
type RemnawaveWebhookTorrentBlockerEventsDto = components['schemas']['RemnawaveWebhookTorrentBlockerEventsDto'];
export type WebhookBody = RemnawaveWebhookUserEventsDto | RemnawaveWebhookCrmEventsDto | RemnawaveWebhookNodeEventsDto | RemnawaveWebhookTorrentBlockerEventsDto;
type EventHandler = (body: any) => Promise<void>;


const handleUserLimited = async (body: RemnawaveWebhookUserEventsDto) => {
    if (!body.data.telegramId) return;

    const [defaultSquad] = await getPlanByTag('default');

    await remnawave.updateUser({
        id: body.data.id,
        trafficLimitStrategy: body.data.trafficLimitStrategy,
        trafficLimitBytes: 51 * 1073741824,
        activeInternalSquads: [defaultSquad.internal_squad]
    });

    const [sub] = await getUserSubRwId(body.data.id);
    await bot.api.sendMessage({
        chat_id: body.data.telegramId,
        text: format`${customEmoji('⚠️', '5283024492380073731')} Достигнут лимит трафика у тарифа "Белые списки", сервера входящие в тариф отключены. Вы можете купить дополнительный пакет трафика в меню подписки или дождаться ежемесячного сброса.`
    });
};

const handleUserTrafficReset = async (body: RemnawaveWebhookUserEventsDto) => {
    if (!body.data.telegramId) return;

    let internalSquads: Array<string> = [];
    const [userSub] = await getUserSubRwId(body.data.id);
    const [plan] = await getPlanById(Number(userSub.sub_plan_id));

    internalSquads.push(plan.internal_squad);
    if (plan.tag !== 'default') {
        const [defaultSquad] = await getPlanByTag('default');
        internalSquads.push(defaultSquad.internal_squad);
    }

    await remnawave.updateUser({
        id: body.data.id,
        trafficLimitStrategy: body.data.trafficLimitStrategy,
        trafficLimitBytes: 50 * 1073741824,
        activeInternalSquads: internalSquads
    });

    await bot.api.sendMessage({
        chat_id: body.data.telegramId,
        text: format`${customEmoji('✅', '5282937545062136804')} У вашей подписки был сброшен месячный лимит трафика.`
    });
};

const handleUserExpired = async (body: RemnawaveWebhookUserEventsDto) => {
    if (!body.data.telegramId) return;

    const [sub] = await getUserSubRwId(body.data.id);
    await bot.api.sendMessage({
        chat_id: body.data.telegramId,
        text: format`${customEmoji('🛑', '5282766682673162903')} Доступ ограничен!\n\nСрок вашей подписки истек. Продлите её сейчас, чтобы не потерять доступ к заблокированным ресурсам.`,
        reply_markup: await extendSubKeyboard(sub.id)
    });
};

const handleUserExpiration = async (body: RemnawaveWebhookUserEventsDto) => {
    if (!body.data.telegramId) return;

    const [sub] = await getUserSubRwId(body.data.id);
    if (body.meta?.expiration == -24) {
        await bot.api.sendMessage({
            chat_id: body.data.telegramId,
            text: format`${customEmoji('📆', '5283128757006151955')} Внимание!\n\nВаша подписка истекает через 1 день. Продлите её заранее, чтобы не потерять доступ к заблокированным ресурсам.`,
            reply_markup: await extendSubKeyboard(sub.id)
        });
    } else if (body.meta?.expiration == -72) {
        await bot.api.sendMessage({
            chat_id: body.data.telegramId,
            text: format`${customEmoji('📆', '5283128757006151955')} Внимание!\n\nВаша подписка истекает через 3 дня. Продлите её заранее, чтобы не потерять доступ к заблокированным ресурсам.`,
            reply_markup: await extendSubKeyboard(sub.id)
        });
    }
};

const handleUserNotConnected = async (body: RemnawaveWebhookUserEventsDto) => {
    if (!body.data.telegramId) return;

    const text = `
🚀 <b>Ваш VPN готов к работе!</b>

Мы заметили, что после оформления подписки вы ещё ни разу не подключались.

✅ Ваша подписка <b>активна</b> и ждёт вас!

🤔 Не получается настроить? Не знаете с чего начать? Мы с радостью поможем разобраться!
    `;
    await bot.api.sendMessage({
        chat_id: body.data.telegramId,
        text,
        parse_mode: 'HTML',
        reply_markup: supportKeyboard
    });
};

const handleTorrentBlocker = async (body: RemnawaveWebhookTorrentBlockerEventsDto) => {
    await bot.api.sendMessage({
        chat_id: body.data.user.telegramId!,
        text: format`${customEmoji('⚠️', '5283024492380073731')} Обнаружен торрент-трафик!

${italic`Ваша подписка временно приостановлена из-за использования торрент-клиента
Пожалуйста, отключайте VPN во время загрузки торрентов`}

Длительность: ${code`${body.data.report.actionReport.blockDuration / 60} мин`}
IP: ${code`${body.data.report.actionReport.ip}`}`,
    });
};

const handleCrmBilling = async (body: RemnawaveWebhookCrmEventsDto) => {
    await bot.api.sendMessage({
        chat_id: process.env.LOG_SYSTEM_CHAT_ID!,
        text: format`${customEmoji('⏳', '5282797662272269017')} Срок действия ноды истекает

Провайдер: ${code`${body.data.providerName}`}
Нода: ${code`${body.data.nodeName}`}`,
        reply_markup: urlKeyboard('Оплатить', body.data.loginUrl, { icon_custom_emoji_id: '5280954842129414223' })
    });
};

const handleNodeConnectionLost = async (body: RemnawaveWebhookNodeEventsDto) => {
    await bot.api.sendMessage({
        chat_id: process.env.LOG_SYSTEM_CHAT_ID!,
        text: format`${customEmoji('📶', '5282928469796236460')} Соединение потеряно

Провайдер: ${code`${body.data.provider?.name}`}
Нода: ${code`${body.data.countryCode} ${body.data.name}`}${body.data.lastStatusMessage ? format`\nПоследний статус: ${code`${body.data.lastStatusMessage}`}` : ''}`
    });
};

const handleNodeConnectionRestored = async (body: RemnawaveWebhookNodeEventsDto) => {
    await bot.api.sendMessage({
        chat_id: process.env.LOG_SYSTEM_CHAT_ID!,
        text: format`${customEmoji('✅', '5282937545062136804')} Соединение восстановлено

Провайдер: ${code`${body.data.provider?.name}`}
Нода: ${code`${body.data.countryCode} ${body.data.name}`}${body.data.lastStatusMessage ? format`\nПоследний статус: ${code`${body.data.lastStatusMessage}`}` : ''}`
    });
};

const handleNodeDisabled = async (body: RemnawaveWebhookNodeEventsDto) => {
    await bot.api.sendMessage({
        chat_id: process.env.LOG_SYSTEM_CHAT_ID!,
        text: format`${customEmoji('🚫', '5282826752085763607')} Нода отключена

Провайдер: ${code`${body.data.provider?.name}`}
Нода: ${code`${body.data.countryCode} ${body.data.name}`}${body.data.lastStatusMessage ? format`\nПоследний статус: ${code`${body.data.lastStatusMessage}`}` : ''}`
    });
};


export const webhookHandlers: Record<string, Record<string, EventHandler>> = {
    user: {
        'user.not_connected': handleUserNotConnected,
        'user.expired': handleUserExpired,
        'user.expiration': handleUserExpiration,
        'user.limited': handleUserLimited,
        'user.traffic_reset': handleUserTrafficReset
    },
    crm: {
        'crm.infra_billing_node_payment_in_48hrs': handleCrmBilling
    },
    node: {
        'node.connection_lost': handleNodeConnectionLost,
        'node.connection_restored': handleNodeConnectionRestored,
        'node.disabled': handleNodeDisabled
    },
    torrent_blocker: {
        'torrent_blocker.report': handleTorrentBlocker
    }
};

export const rwWh: FastifyPluginAsync = async (server: FastifyInstance) => {
    server.post('/rwwebhook', async (request: FastifyRequest<{ Body: WebhookBody; }>, reply: FastifyReply) => {
        const body = request.body;

        if (!body?.scope) {
            return await reply.code(200).send({ status: 'ok' });
        }

        try {
            const handlers = webhookHandlers[body.scope];
            const handler = handlers?.[body.event];

            if (handler) {
                await handler(body as any);
            } else {
                console.warn(`Unhandled webhook event: ${body.scope}.${body.event}`);
            }
        } catch (error) {
            console.error('[rwWh]', body.event, error);
            if (isUnreachable(error) && body.scope === 'user' && body.data?.telegramId) {
                const user = await findUser(body.data.telegramId);
                if (user) {
                    await setActive(user.id, false);
                }
            }
        } finally {
            return await reply.code(200).send({ status: 'ok' });
        }
    });
};