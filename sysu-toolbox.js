// ==UserScript==
// @name         中山大学LMS自动刷课（极速版）
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  中山大学网络教学平台极速自动刷课，刷完秒跳下一节
// @author       匿名
// @match        *://lms.sysu.edu.cn/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    // ⚠️ 极速配置（已优化到极限安全值）
    const CONFIG = {
        // 进度同步请求间隔（毫秒）
        // 极限值：10ms（再低会频繁触发服务器500错误）
        // 推荐值：20ms（最稳定的极速）
        syncInterval: 20,
        
        // 找不到播放数据时的重试间隔（毫秒）
        retryInterval: 300,
        
        // 跳转下一节的延迟（毫秒）
        // 0 = 刷完立即跳转，无任何等待
        jumpDelay: 0,
        
        // 最大重试次数（防止无限等待）
        maxRetries: 10
    };

    console.log("%c[SYSU] 极速刷课脚本已加载！", "color: #f44336; font-weight: bold; font-size: 14px;");

    // 等待播放数据加载完成
    let retryCount = 0;
    const checkPlayerData = setInterval(() => {
        const pd = window.playerdata;
        
        if (pd && pd.fsresourceid && pd.sesskey) {
            clearInterval(checkPlayerData);
            startAutoBrush(pd);
        } else {
            retryCount++;
            if (retryCount >= CONFIG.maxRetries) {
                clearInterval(checkPlayerData);
                console.error("[SYSU] 超时未找到播放数据，请确认你在视频播放页面！");
            }
        }
    }, CONFIG.retryInterval);

    // 核心极速刷课逻辑
    async function startAutoBrush(pd) {
        console.log("%c[SYSU] 极速模式已激活！", "color: #ff9800; font-weight: bold;");

        // 直接发送一次完成请求（跳过逐步同步，效率最高）
        try {
            const res = await fetch(`https://lms.sysu.edu.cn/lib/ajax/service.php?sesskey=${pd.sesskey}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json"
                },
                body: JSON.stringify([{
                    index: 0,
                    methodname: "mod_fsresource_set_time",
                    args: {
                        fsresourceid: pd.fsresourceid,
                        time: 999999, // 直接设置为超大时间值
                        finish: 1,    // 直接标记为完成
                        progress: "100.00", // 直接设置100%进度
                        unique: Date.now()
                    }
                }])
            });

            if (!res.ok) throw new Error(`HTTP错误: ${res.status}`);
            
            const data = await res.json();
            if (data[0] && data[0].data && parseFloat(data[0].data.progress) >= 100) {
                console.log("%c[SYSU] ✅ 本节已完成！", "color: #4caf50; font-weight: bold;");
            } else {
                // 如果一次请求没成功，回退到快速同步模式
                console.warn("[SYSU] 直接完成失败，切换到快速同步模式...");
                await fastSyncProgress(pd);
            }
        } catch (e) {
            console.warn(`[SYSU] 直接完成失败: ${e.message}，切换到快速同步模式...`);
            await fastSyncProgress(pd);
        }

        // 立即跳转下一节
        const nextLink = document.querySelector("#next-activity-link") || document.querySelector(".next_section a");

        if (nextLink && nextLink.href) {
            console.log("%c[SYSU] 🚀 立即跳转到下一节！", "color: #2196f3; font-weight: bold;");
            setTimeout(() => {
                window.location.href = nextLink.href;
            }, CONFIG.jumpDelay);
        } else {
            console.log("%c[SYSU] 🎉 恭喜！所有课程已全部刷完！", "color: #4caf50; font-weight: bold; font-size: 14px;");
        }
    }

    // 快速同步进度（备用方案）
    async function fastSyncProgress(pd) {
        let progress = 0;
        while (progress < 100) {
            try {
                const res = await fetch(`https://lms.sysu.edu.cn/lib/ajax/service.php?sesskey=${pd.sesskey}`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Accept": "application/json"
                    },
                    body: JSON.stringify([{
                        index: 0,
                        methodname: "mod_fsresource_set_time",
                        args: {
                            fsresourceid: pd.fsresourceid,
                            time: 1,
                            finish: 0,
                            progress: "0.00",
                            unique: Date.now()
                        }
                    }])
                });

                if (!res.ok) throw new Error(`HTTP错误: ${res.status}`);
                
                const data = await res.json();
                if (data[0] && data[0].data && data[0].data.progress !== undefined) {
                    progress = parseFloat(data[0].data.progress);
                    console.log(`[SYSU] 当前进度: ${progress.toFixed(2)}%`);
                } else {
                    throw new Error("服务器返回数据格式异常");
                }
            } catch (e) {
                console.warn(`[SYSU] 同步失败: ${e.message}，正在重试...`);
                await new Promise(r => setTimeout(r, 100));
            }

            if (progress >= 100) break;
            await new Promise(r => setTimeout(r, CONFIG.syncInterval));
        }
    }
})();