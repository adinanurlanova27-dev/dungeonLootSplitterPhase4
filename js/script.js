// One localStorage key for the entire application state object
const STORAGE_KEY = "lootSplitterState";

const SERVER_BASE_URL = "https://goldtop.hopto.org";
const STUDENT_ID = "adinaNurlanova";

// Shared application state (lootInventory is the single source of truth; partySize defaults to 1)
let lootInventory = [];
let partySize = 1;

// Cache existing DOM elements by ID
const partySizeInput = document.getElementById("party-size");
const partyMessage = document.getElementById("party-message");
const nameInput = document.getElementById("loot-name");
const valueInput = document.getElementById("loot-value");
const quantityInput = document.getElementById("loot-quantity");
const addButton = document.getElementById("add-loot-btn");
const splitButton = document.getElementById("split-loot-btn");
const resetAllButton = document.getElementById("reset-all-btn");
const syncServerButton = document.getElementById("sync-server-btn");
const loadServerButton = document.getElementById("load-server-btn");
const validationMessage = document.getElementById("validation-message");
const splitMessage = document.getElementById("split-message");
const serverMessage = document.getElementById("server-message");
const noLootMessage = document.getElementById("noLootMessage");
const lootTableContainer = document.getElementById("lootTableContainer");
const lootRows = document.getElementById("lootRows");
const lootTotalContainer = document.getElementById("loot-total-container");
const totalLootDisplay = document.getElementById("totalLoot");
const splitTotalContainer = document.getElementById("split-total-container");
const splitTotalDisplay = document.getElementById("split-total-value");
const perMemberContainer = document.getElementById("per-member-container");
const perMemberDisplay = document.getElementById("per-member-value");

// Updates user-visible feedback for server sync and load operations
function setServerStatus(message, isSuccess) {
    serverMessage.textContent = message;
    serverMessage.className = isSuccess ? "status-message success" : "status-message";
}

// Checks whether the value is an integer equal to at least 1
function isValidPartySize(value) {
    return typeof value === "number" && Number.isFinite(value) && Number.isInteger(value) && value >= 1;
}

// Validates a single loot item before transferring it into application state
function isValidLootItem(item) {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
        return false;
    }

    const hasValidName = typeof item.name === "string" && item.name.trim() !== "";
    const hasValidValue = typeof item.value === "number" && Number.isFinite(item.value) && item.value >= 0;
    const hasValidQuantity =
        typeof item.quantity === "number" &&
        Number.isFinite(item.quantity) &&
        Number.isInteger(item.quantity) &&
        item.quantity >= 1;

    return hasValidName && hasValidValue && hasValidQuantity;
}

// Validates the server's `state` object before assigning to memory or localStorage
function isValidServerState(state) {
    if (state === null || typeof state !== "object" || Array.isArray(state)) {
        return false;
    }

    if (!Array.isArray(state.loot) || !isValidPartySize(state.partySize)) {
        return false;
    }

    for (let i = 0; i < state.loot.length; i++) {
        if (!isValidLootItem(state.loot[i])) {
            return false;
        }
    }

    return true;
}

// Serializes current state into a single JSON object and stores it in localStorage
function saveState() {
    const stateToSave = {
        lootArray: lootInventory,
        partySize: partySize
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToSave));
}

// Extracts, analyzes, and verifies the saved state when loading a page without rendering
function restoreState() {
    const rawSaved = localStorage.getItem(STORAGE_KEY);

    if (rawSaved === null) {
        partySize = 1;
        partySizeInput.value = String(partySize);
        return;
    }

    let parsed;
    try {
        parsed = JSON.parse(rawSaved);
    } catch (error) {
        lootInventory = [];
        partySize = 1;
        partySizeInput.value = String(partySize);
        return;
    }

    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
        lootInventory = [];
        partySize = 1;
        partySizeInput.value = String(partySize);
        return;
    }

    if (isValidPartySize(parsed.partySize)) {
        partySize = parsed.partySize;
    } else {
        partySize = 1;
    }
    partySizeInput.value = String(partySize);

    const validLoot = [];
    if (Array.isArray(parsed.lootArray)) {
        for (let i = 0; i < parsed.lootArray.length; i++) {
            const candidate = parsed.lootArray[i];
            if (isValidLootItem(candidate)) {
                validLoot.push({
                    name: candidate.name.trim(),
                    value: candidate.value,
                    quantity: candidate.quantity
                });
            }
        }
    }

    lootInventory = validLoot;
}

// Clears the state in memory, restores default party size to 1, and removes the localStorage entry
function resetAll() {
    lootInventory = [];
    partySize = 1;
    partySizeInput.value = "1";

    validationMessage.textContent = "";
    validationMessage.className = "status-message";
    partyMessage.textContent = "";
    partyMessage.className = "status-message";
    serverMessage.textContent = "";
    serverMessage.className = "status-message";

    localStorage.removeItem(STORAGE_KEY);

    updateUI();
}

// Updates partySize state when input changes; invalid input does not overwrite saved partySize
function handlePartySizeChange() {
    const rawPartySize = partySizeInput.value.trim();
    const parsedSize = Number(rawPartySize);

    if (rawPartySize === "" || !isValidPartySize(parsedSize)) {
        partySize = null;
        partyMessage.textContent = rawPartySize !== ""
            ? "Enter a whole number of 1 or more party members."
            : "";
        updateUI();
        return;
    }

    partySize = parsedSize;
    partyMessage.textContent = "";
    saveState();
    updateUI();
}

// Validates inputs before mutating loot state, persists state, then updates UI
function addLoot() {
    validationMessage.textContent = "";
    validationMessage.className = "status-message";

    const itemName = nameInput.value.trim();
    const rawValue = valueInput.value.trim();
    const rawQuantity = quantityInput.value.trim();

    const itemValue = Number(rawValue);
    const itemQuantity = Number(rawQuantity);

    if (itemName === "") {
        validationMessage.textContent = "Error: Loot name cannot be empty.";
        return;
    }
// Zero is allowed for free/found items, but negative or non-finite values are rejected
    if (rawValue === "" || !Number.isFinite(itemValue) || itemValue < 0) {
        validationMessage.textContent = "Error: Loot value must be a valid number of 0.00 or more.";
        return;
    }

    if (
        rawQuantity === "" ||
        !Number.isFinite(itemQuantity) ||
        !Number.isInteger(itemQuantity) ||
        itemQuantity < 1
    ) {
        validationMessage.textContent = "Error: Quantity must be a whole number of 1 or more.";
        return;
    }
// Store each item as a plain object literal with name, value, and quantity
    lootInventory.push({
        name: itemName,
        value: itemValue,
        quantity: itemQuantity
    });

    validationMessage.textContent =
        "Added " + itemQuantity + " × '" + itemName + "' ($" + itemValue.toFixed(2) + " each).";
    validationMessage.className = "status-message success";

    nameInput.value = "";
    valueInput.value = "";
    quantityInput.value = "1";
    nameInput.focus();

    saveState();
    updateUI();
}

// Removes the selected loot item using splice(), saves state, and refreshes the UI
function removeLoot(index) {
    if (index < 0 || index >= lootInventory.length) {
        return;
    }

    lootInventory.splice(index, 1);
    validationMessage.textContent = "";
    validationMessage.className = "status-message";

    saveState();
    updateUI();
}

// Sends current state to the server via POST without mutating state, saving locally, or calling updateUI()
function syncToServer() {
    const payload = {
        studentId: STUDENT_ID,
        state: {
            loot: lootInventory,
            partySize: partySize
        }
    };

    fetch(`${SERVER_BASE_URL}/save/${STUDENT_ID}`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
    })
        .then((response) => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
        })
        .then((data) => {
            if (
                data === null ||
                typeof data !== "object" ||
                Array.isArray(data) ||
                data.status !== "saved" ||
                data.studentId !== STUDENT_ID
            ) {
                throw new Error("Unexpected server response");
            }

            setServerStatus("Synced state to server.", true);
        })
        .catch((error) => {
            setServerStatus(`Sync failed: ${error.message}`, false);
        });
}

// Loads saved state from the server via GET; validates completely before assigning, saving, or rendering
function loadFromServer() {
    fetch(`${SERVER_BASE_URL}/load/${STUDENT_ID}`)
        .then((response) => {
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            return response.json();
        })
        .then((data) => {
            if (
                data === null ||
                typeof data !== "object" ||
                Array.isArray(data) ||
                data.studentId !== STUDENT_ID
            ) {
                throw new Error("Invalid server response or studentId mismatch");
            }

            if (data.status === "empty") {
                setServerStatus("No saved state found on server.", false);
                return;
            }

            if (data.status !== "loaded" || !isValidServerState(data.state)) {
                throw new Error("Returned server state failed validation");
            }

            const validatedLoot = [];
            for (let i = 0; i < data.state.loot.length; i++) {
                const item = data.state.loot[i];
                validatedLoot.push({
                    name: item.name.trim(),
                    value: item.value,
                    quantity: item.quantity
                });
            }

            lootInventory = validatedLoot;
            partySize = data.state.partySize;
            partySizeInput.value = String(partySize);
            partyMessage.textContent = "";
            partyMessage.className = "status-message";

            saveState();
            updateUI();
            setServerStatus("Loaded state from server.", true);
        })
        .catch((error) => {
            setServerStatus(`Load failed: ${error.message}`, false);
        });
}

// Centralizes all totals, list rendering, split math, button gating, and visibility
// Never reads from or writes to localStorage
function updateUI() {
    let totalLoot = 0;
    for (let i = 0; i < lootInventory.length; i++) {
        totalLoot += lootInventory[i].value * lootInventory[i].quantity;
    }

    lootRows.innerHTML = "";
    const hasLoot = lootInventory.length > 0;
    const hasValidPartySize = isValidPartySize(partySize);

    if (!hasLoot) {
        noLootMessage.classList.remove("hidden");
        lootTableContainer.classList.add("hidden");
    } else {
        noLootMessage.classList.add("hidden");
        lootTableContainer.classList.remove("hidden");

        for (let i = 0; i < lootInventory.length; i++) {
            const row = document.createElement("div");
            row.className = "loot-row";

            const nameCell = document.createElement("div");
            nameCell.className = "loot-cell";
            nameCell.textContent = lootInventory[i].name;

            const valueCell = document.createElement("div");
            valueCell.className = "loot-cell";
            valueCell.textContent = "$" + lootInventory[i].value.toFixed(2);

            const quantityCell = document.createElement("div");
            quantityCell.className = "loot-cell";
            quantityCell.textContent = String(lootInventory[i].quantity);

            const actionCell = document.createElement("div");
            actionCell.className = "loot-cell loot-actions";

            const removeBtn = document.createElement("button");
            removeBtn.type = "button";
            removeBtn.textContent = "Remove";
            removeBtn.addEventListener("click", function () {
                removeLoot(i);
            });

            actionCell.appendChild(removeBtn);

            row.appendChild(nameCell);
            row.appendChild(valueCell);
            row.appendChild(quantityCell);
            row.appendChild(actionCell);

            lootRows.appendChild(row);
        }
    }

    if (!hasLoot) {
        splitButton.disabled = true;
        lootTotalContainer.classList.add("hidden");
        splitTotalContainer.classList.add("hidden");
        perMemberContainer.classList.add("hidden");
        splitMessage.textContent = "Add loot items to enable splitting.";
        splitMessage.className = "status-message";
        return;
    }

    totalLootDisplay.textContent = totalLoot.toFixed(2);
    lootTotalContainer.classList.remove("hidden");
    splitTotalDisplay.textContent = totalLoot.toFixed(2);
    splitTotalContainer.classList.remove("hidden");

    if (!hasValidPartySize) {
        splitButton.disabled = true;
        perMemberContainer.classList.add("hidden");
        splitMessage.textContent = "Enter a valid party size (whole number of 1 or more) to split loot.";
        splitMessage.className = "status-message";
        return;
    }

    splitButton.disabled = false;
    const perMemberShare = totalLoot / partySize;
    perMemberDisplay.textContent = perMemberShare.toFixed(2);
    perMemberContainer.classList.remove("hidden");

    splitMessage.textContent =
        "Split $" + totalLoot.toFixed(2) + " among " + partySize + " party member(s).";
    splitMessage.className = "status-message success";
}

// Register event listeners (never auto-load from server on page startup)
addButton.addEventListener("click", addLoot);
splitButton.addEventListener("click", updateUI);
resetAllButton.addEventListener("click", resetAll);
syncServerButton.addEventListener("click", syncToServer);
loadServerButton.addEventListener("click", loadFromServer);
partySizeInput.addEventListener("input", handlePartySizeChange);
partySizeInput.addEventListener("change", handlePartySizeChange);

// Startup lifecycle: restore local state before first UI render
restoreState();
updateUI();
