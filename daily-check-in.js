(() => {
    "use strict";

    const STORAGE_KEY = "musicSessionDailyCheckIn";
    const TOTAL_DAYS = 7;

    function getToday() {
        const now = new Date();

        return [
            now.getFullYear(),
            String(now.getMonth() + 1).padStart(2, "0"),
            String(now.getDate()).padStart(2, "0")
        ].join("-");
    }

    function loadProgress() {
        try {
            const data = JSON.parse(
                localStorage.getItem(STORAGE_KEY) || "null"
            );

            if (
                data &&
                Number.isInteger(data.day) &&
                data.day >= 0 &&
                data.day <= TOTAL_DAYS
            ) {
                return data;
            }
        } catch (error) {
            console.warn("Daily Check-In:", error);
        }

        return {
            day: 0,
            lastDate: ""
        };
    }

    function saveProgress(progress) {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(progress)
            );

            return true;
        } catch (error) {
            console.error("Daily Check-In:", error);
            return false;
        }
    }

    function showDailyCheckIn() {
        if (document.getElementById("dailyCheckInDialog")) {
            return;
        }

        const progress = loadProgress();
        const today = getToday();

        if (progress.lastDate === today) {
            return;
        }

        const nextDay = (progress.day % TOTAL_DAYS) + 1;

        const dialog = document.createElement("dialog");

        dialog.id = "dailyCheckInDialog";
        dialog.className = "daily-check-in-dialog";
        dialog.setAttribute(
            "aria-labelledby",
            "dailyCheckInTitle"
        );

        let cards = "";

        for (let day = 1; day <= TOTAL_DAYS; day++) {
            const completed = day < nextDay;
            const available = day === nextDay;

            const status = completed
                ? "Completed"
                : available
                    ? "Available"
                    : "Locked";

            const icon = completed
                ? "✓"
                : available
                    ? "🎁"
                    : "🔒";

            cards += `
                <div class="dci-day
                    ${completed ? "completed" : ""}
                    ${available ? "available" : ""}">

                    <strong>Day ${day}</strong>

                    <span class="dci-icon">
                        ${icon}
                    </span>

                    <small>${status}</small>
                </div>
            `;
        }

        dialog.innerHTML = `
            <h2 id="dailyCheckInTitle">
                🎁 Daily Check-In
            </h2>

            <p>
                Come back every day to continue
                your progression!
            </p>

            <div class="dci-grid">
                ${cards}
            </div>

            <button type="button" id="dciClaim">
                Check In — Day ${nextDay}
            </button>

            <small class="dci-footer">
                Next check-in available at midnight.
            </small>
        `;

        document.body.appendChild(dialog);

        dialog.addEventListener("cancel", event => {
            event.preventDefault();
        });

        document.getElementById("dciClaim")
            .addEventListener("click", () => {

                const current = loadProgress();
                const claimDate = getToday();

                if (current.lastDate === claimDate) {
                    dialog.close();
                    dialog.remove();
                    return;
                }

                const saved = saveProgress({
                    day: (current.day % TOTAL_DAYS) + 1,
                    lastDate: claimDate
                });

                if (!saved) {
                    alert("Unable to save check-in progress.");
                    return;
                }

                dialog.close();
                dialog.remove();
            });

        dialog.showModal();
    }

    function initialize() {
        showDailyCheckIn();

        console.info("Daily Check-In initialized.");

        window.addEventListener(
            "pageshow",
            showDailyCheckIn
        );
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initialize,
            { once: true }
        );
    } else {
        initialize();
    }

})();