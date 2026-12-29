import 'dotenv/config';
import { bot } from './bot.js';
import { serverFastify } from './services/webhooks/index.js';
import { startTrafficSync } from './utils/sync-traffic.js';
import { initDatabase } from './database/index.js';


const botStart = async () => {
    const signals = ["SIGINT", "SIGTERM"];

    for (const signal of signals) {
        process.on(signal, async () => {
            console.log(`Received ${signal}. Initiating graceful shutdown...`);
            await bot.stop();
            process.exit(0);
        });
    }

    process.on("uncaughtException", (error) => {
        console.error("Uncaught exception:", error);
    });

    process.on("unhandledRejection", (error) => {
        console.error("Unhandled rejection:", error);
    });

    serverFastify();
    await initDatabase();
    startTrafficSync();
    await bot.start();
};

botStart();