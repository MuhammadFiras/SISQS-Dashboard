
const broker = "wss://broker.hivemq.com:8884/mqtt";

const topics = {
    telemetry: "sisqs/home01/telemetry",
    alerts: "sisqs/home01/alerts",
    command: "sisqs/home01/command",
    analysis: "sisqs/home01/analysis",
    recommendations: "sisqs/home01/recommendations"
};

const connectionStatus = document.getElementById("connection");
const messageList = document.getElementById("messageList");

let electricityTariff = 0;

document.getElementById("electricityTariff").addEventListener("input", (event) => {
    electricityTariff = Math.max(0, Number(event.target.value) || 0);
});

const client = mqtt.connect(broker, {
    clientId: "SISQS-Dashboard-" + Math.random().toString(16).slice(2, 10),
    clean: true,
    connectTimeout: 10000,
    reconnectPeriod: 3000
});

// Chart setup
const powerChart = new Chart(
    document.getElementById("powerChart"),
    {
        type: "line",
        data: {
            labels: [],
            datasets: [
                {
                    label: "Household Power (W)",
                    data: [],
                    borderColor: "#0f766e",
                    backgroundColor: "#0f766e22",
                    fill: true,
                    tension: 0.3
                },
                {
                    label: "Appliance Power (W)",
                    data: [],
                    borderColor: "#f59e0b",
                    backgroundColor: "#f59e0b22",
                    fill: false,
                    tension: 0.3
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                intersect: false,
                mode: "index"
            },
            scales: {
                y: {
                    beginAtZero: true,
                    title: {
                        display: true,
                        text: "Power (W)"
                    }
                }
            }
        }
    }
);


client.on("connect", () => {
    console.log("Connected to HiveMQ");

    connectionStatus.textContent = "Connected";
    connectionStatus.style.background = "#166534";

    client.subscribe([
        topics.telemetry,
        topics.alerts,
        topics.analysis,
        topics.recommendations
    ]);
});

client.on("reconnect", () => {
    connectionStatus.textContent = "Reconnecting...";
    connectionStatus.style.background = "#854d0e";
});

client.on("error", (error) => {
    console.error("MQTT Error:", error);
    connectionStatus.textContent = "Connection Error";
    connectionStatus.style.background = "#7f1d1d";
});

client.on("message", (topic, payload) => {
    const message = payload.toString();

    if (topic === topics.telemetry) {
        try {
            updateDashboard(JSON.parse(message));
        } catch (error) {
            console.error("Invalid telemetry JSON:", message);
        }
    } else {
        if (topic === topics.recommendations) {
            try {
                const data = JSON.parse(message);
                addMessage("SMART RECOMMENDATION", data);
            } catch {
                addMessage("SMART RECOMMENDATION", message);
            }
        } else if (topic === topics.alerts) {
            try {
                const data = JSON.parse(message);
                addMessage("ELECTRICITY ALERT", data);
            } catch {
                addMessage("ELECTRICITY ALERT", message);
            }
        } else {
            addMessage("SYSTEM ANALYSIS", message);
        }
    }
});

function updateDashboard(data) {

    // Electricity cost estimation
    const energyWh = Number(data.household_energy) || 0;
    const energyKWh = energyWh / 1000;
    const estimatedCost = energyKWh * electricityTariff;

    document.getElementById("electricityCost").textContent =
        "Rp " + Math.round(estimatedCost).toLocaleString("id-ID");

    document.getElementById("householdPower").textContent =
        `${data.household_power ?? "--"} W`;

    document.getElementById("appliancePower").textContent =
        `${data.appliance_power ?? "--"} W`;

    document.getElementById("batterySoc").textContent =
        `${data.battery_soc ?? "--"} %`;

        // Battery visual indicator
        const battery = Number(data.battery_soc ?? 0);
        const batteryProgress = document.getElementById("batteryProgress");

        batteryProgress.style.width = `${Math.max(0, Math.min(100, battery))}%`;

        batteryProgress.style.background =
            battery <= 25 ? "#dc2626" :
            battery <= 50 ? "#f59e0b" :
            battery <= 75 ? "#eab308" : "#16a34a";

        document.getElementById("batteryStatus").textContent =
            battery <= 25 ? "Critical Battery" :
            battery <= 50 ? "Low Battery" :
            battery <= 75 ? "Moderate Battery" : "Sufficient Battery";

        // Environmental status
        const temperature = Number(data.temperature);
        const humidity = Number(data.humidity);

        let environment = "NORMAL";
        let description = "Environmental conditions are stable.";

        if (temperature > 38) {
            environment = "HOT";
            description = "High temperature detected.";
        } else if (temperature < 18) {
            environment = "COLD";
            description = "Low temperature detected.";
        } else if (humidity > 70) {
            environment = "HUMID";
            description = "High humidity detected.";
        }

        document.getElementById("environmentStatus").textContent = environment;
        document.getElementById("environmentDescription").textContent = description;

    document.getElementById("energyUsage").textContent =
        `${data.household_energy ?? "--"} Wh`;

    document.getElementById("temperature").textContent =
        `${data.temperature ?? "--"} °C`;

    document.getElementById("humidity").textContent =
        `${data.humidity ?? "--"} %`;

    document.getElementById("lightLevel").textContent =
        data.light_level ?? "--";

    document.getElementById("motion").textContent =
        data.motion_detected ? "Detected" : "No Motion";

    document.getElementById("savingMode").textContent =
        data.saving_mode ? "Enabled" : "Disabled";

    document.getElementById("relayStatus").textContent =
        data.relay ? "ON" : "OFF";

    document.getElementById("alertStatus").textContent =
        Number(data.household_power) > 1200 ? "HIGH USAGE" :
        Number(data.household_power) > 800 ? "WARNING" : "NORMAL";

    // Update energy history chart
    const now = new Date().toLocaleTimeString();

    powerChart.data.labels.push(now);

    powerChart.data.datasets[0].data.push(
        Number(data.household_power) || 0
    );

    powerChart.data.datasets[1].data.push(
        Number(data.appliance_power) || 0
    );

    // Keep the latest 20 readings
    if (powerChart.data.labels.length > 20) {
        powerChart.data.labels.shift();

        powerChart.data.datasets.forEach(dataset => {
            dataset.data.shift();
        });
    }

    powerChart.update();

    // Live system summary
    const power = Number(data.household_power) || 0;
    const temp = Number(data.temperature) || 0;

    document.getElementById("summaryPower").textContent =
        `Power consumption: ${power} W - ${
            power > 1200 ? "HIGH USAGE" :
            power > 800 ? "WARNING" : "NORMAL"
        }`;

    document.getElementById("summaryBattery").textContent =
        `Battery condition: ${
            battery <= 25 ? "CRITICAL" :
            battery <= 50 ? "LOW" :
            battery <= 75 ? "MODERATE" : "SUFFICIENT"
        } (${battery}%)`;

    document.getElementById("summaryEnvironment").textContent =
        `Temperature: ${temp}°C | ${
            temp > 38 ? "High temperature detected" : "Normal temperature"
        }`;

    document.getElementById("summarySaving").textContent =
        `Saving Mode: ${data.saving_mode ? "ENABLED" : "DISABLED"}`;

    document.getElementById("lastUpdate").textContent =
        `Last update: ${new Date().toLocaleTimeString()}`;

}

function sendCommand(command) {
    if (!client.connected) {
        alert("Dashboard is not connected to HiveMQ!");
        return;
    }

    client.publish(topics.command, command);
    addMessage("Command Sent", command);
}

function addMessage(type, data) {
    const item = document.createElement("div");
    item.className = "message";

    const heading = document.createElement("strong");
    heading.textContent = type;
    item.appendChild(heading);

    const details = document.createElement("p");

    if (typeof data === "object" && data !== null) {
        const recommendation =
            data.recommendation || data.message || data.status || "";

        details.textContent = recommendation
            ? `${recommendation} | Priority: ${data.priority || "N/A"}`
            : JSON.stringify(data);
    } else {
        details.textContent = String(data);
    }

    item.appendChild(details);
    messageList.prepend(item);

    while (messageList.children.length > 10) {
        messageList.removeChild(messageList.lastChild);
    }
}
