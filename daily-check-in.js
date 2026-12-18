(() => {
    "use strict";

    const TOTAL_DAYS = 7;
    const cloud = window.MSHCloud;
    if (!cloud) return;
    let dismissedOn = -1;
    let accountId = null;
    function removeDialog() {
        const dialog = document.getElementById("dailyCheckInDialog");
        if (dialog) { dialog.close(); dialog.remove(); }
    }

    function showDailyCheckIn() {
        const { user, ready, connected, checkin: progress } = cloud.snapshot();
        const today = cloud.dayNumber();
        if (!user || !ready || !connected || dismissedOn === today || progress.lastDay >= today) {
            return;
        }

        const nextDay = (progress.day % TOTAL_DAYS) + 1;
        const existing = document.getElementById("dailyCheckInDialog");
        if (existing?.dataset.nextDay === String(nextDay)) return;
        if (existing) removeDialog();

        const dialog = document.createElement("dialog");

        dialog.id = "dailyCheckInDialog";
        dialog.dataset.nextDay = String(nextDay);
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
            <button type="button" id="dciLater" class="msh-login-button" style="margin-top:10px">Later</button>

            <small class="dci-footer">
                Next check-in available at midnight (WIB).
            </small>
        `;

        document.body.appendChild(dialog);

        function dismiss() { dismissedOn = cloud.dayNumber(); removeDialog(); }
        dialog.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
        dialog.querySelector("#dciLater").onclick = dismiss;
        dialog.querySelector("#dciClaim").onclick = async () => {
            const button = dialog.querySelector("#dciClaim");
            button.disabled = true;
            try { await cloud.claim(); removeDialog(); }
            catch (error) {
                button.disabled = false;
                alert("Unable to check in: " + error.message);
            }
        };
        dialog.showModal();
    }

    cloud.subscribe(({user, ready, connected, checkin}) => {
        if(accountId !== user?.uid) {
            accountId = user?.uid;
            dismissedOn = -1;
            removeDialog();
        }
        if(!ready || !connected || checkin.lastDay >= cloud.dayNumber()) removeDialog();
        else showDailyCheckIn();
    });
    window.addEventListener("pageshow", showDailyCheckIn);
    window.addEventListener("focus", showDailyCheckIn);
    setInterval(showDailyCheckIn, 60000);
})();
