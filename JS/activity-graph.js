document.addEventListener("DOMContentLoaded", async () => {
    const token = localStorage.getItem("token");
    if (!token) {
        window.location.href = "signin.html";
        return;
    }

    // Date selector elements
    const dateSelector = document.getElementById('date-selector');
    const prevDateBtn = document.getElementById('prev-date');
    const nextDateBtn = document.getElementById('next-date');
    const currentDateBtn = document.getElementById('current-date-btn');
    
    let availableDates = [];
    let currentDateIndex = 0;
    let selectedDate = new Date().toISOString().split('T')[0];
    let cachedData = {};
    let lastUpdateTime = 0;
    let sessionId = null;
   
    const activityState = {
        sessionId: null,
        intervals: new Set(),
        pendingRequests: new Set(),
        lastUpdate: 0
    };


    const API_BASE_URL = "http://localhost:5002/api";
    
    // Helper function to format dates consistently
    function formatDateForDisplay(dateStr) {
        const [year, month, day] = dateStr.split('-');
        return `${day}-${month}-${year}`;
    }

    async function initDateSelector() {
        try {
            const response = await fetch(`${API_BASE_URL}/activity/dates`, {
                headers: { "Authorization": `Bearer ${token}` }
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || "Failed to fetch available dates");
            }

            // Get current date in user's timezone
            const now = new Date();
            const todayStr = now.toISOString().split('T')[0];
            
            // Process available dates
            availableDates = (await response.json()).map(d => new Date(d).toISOString().split('T')[0]);
            availableDates.sort((a, b) => new Date(b) - new Date(a));

            // Always include today if it's not in the response
            if (!availableDates.includes(todayStr)) {
                availableDates.unshift(todayStr);
            }

            // Set current selection
            currentDateIndex = availableDates.indexOf(todayStr);
            selectedDate = todayStr;

            // Build dropdown
            if (dateSelector) {
                dateSelector.innerHTML = '';
                availableDates.forEach(dateStr => {
                    const option = document.createElement('option');
                    option.value = dateStr;
                    option.textContent = formatDateForDisplay(dateStr);
                    option.selected = dateStr === todayStr;
                    dateSelector.appendChild(option);
                });
            }

            updateNavButtons();


            } catch (error) {
            console.error("Date selector initialization error:", error);
            showErrorToast("Failed to load activity dates. Please try again later.");
            // Fallback to today's date
            const todayStr = new Date().toISOString().split('T')[0];
            availableDates = [todayStr];
            selectedDate = todayStr;
            currentDateIndex = 0;
            updateNavButtons();
        }
    }

    // Update navigation buttons state
    function updateNavButtons() {
        const todayStr = new Date().toISOString().split('T')[0];
        if (prevDateBtn) prevDateBtn.disabled = currentDateIndex <= 0;
        if (nextDateBtn) nextDateBtn.disabled = currentDateIndex >= availableDates.length - 1;
        if (currentDateBtn) currentDateBtn.disabled = selectedDate === todayStr;
    }

    // Today button handler
    if (currentDateBtn) {
        currentDateBtn.addEventListener('click', async () => {
            const todayStr = new Date().toISOString().split('T')[0];
            
            // Add today to dates if not present
            if (!availableDates.includes(todayStr)) {
                availableDates.unshift(todayStr);
                if (dateSelector) {
                    const option = document.createElement('option');
                    option.value = todayStr;
                    option.textContent = formatDateForDisplay(todayStr);
                    dateSelector.insertBefore(option, dateSelector.firstChild);
                }
            }
            
            // Update selection
            selectedDate = todayStr;
            currentDateIndex = availableDates.indexOf(todayStr);
            if (dateSelector) dateSelector.value = todayStr;
            
            await updateActivityData();
            updateNavButtons();
        });
    }

    // Date selector change handler
    if (dateSelector) {
        dateSelector.addEventListener('change', async (e) => {
            selectedDate = e.target.value;
            currentDateIndex = availableDates.indexOf(selectedDate);
            await updateActivityData();
            updateNavButtons();
        });
    }

    // Activity session management
    async function startActivitySession(retries = 3) {
        let requestKey; // Declare at function scope
        
        try {
            const controller = new AbortController();
            requestKey = Symbol('startSession'); // Now accessible in finally
            activityState.pendingRequests.add(requestKey);

            const response = await fetch(`${API_BASE_URL}/activity/start`, {
                method: "POST",
                headers: { "Authorization": `Bearer ${token}` },
                signal: controller.signal
            });

            if (!response.ok) throw new Error(await response.text());
            
            const data = await response.json();
            if (data.sessionId) {
                activityState.sessionId = data.sessionId;
                startHeartbeat();
                setupCleanup();
            }
        } catch (error) {
            if (retries > 0) {
                setTimeout(() => startActivitySession(retries - 1), 2000 * (4 - retries));
            } else {
                console.error("Final attempt failed, continuing without tracking");
            }
        } finally {
            if (requestKey) { // Safely check if defined
                activityState.pendingRequests.delete(requestKey);
            }
        }
    }

    async function sendHeartbeat() {
        if (!activityState.sessionId) return;
        
        try {
            const response = await fetch(`${API_BASE_URL}/activity/heartbeat`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ sessionId: activityState.sessionId })
            });
            
            if (!response.ok) {
                console.error("Heartbeat failed, ending session");
                await endActivitySession();
                clearInterval(window.heartbeatInterval);
            } else {
                // Only update if heartbeat was successful
                await updateActivityData(true);
            }
        } catch (error) {
            console.error("Heartbeat error:", error);
            clearInterval(window.heartbeatInterval);
        }
    }
        
    // Modify the heartbeat to trigger updates
    function startHeartbeat() {
        // Clear any existing interval
        if (window.heartbeatInterval) {
            clearInterval(window.heartbeatInterval);
        }

        window.heartbeatInterval = setInterval(async () => {
            if (!activityState.sessionId) {
                clearInterval(window.heartbeatInterval);
                return;
            }

            try {
                // Send heartbeat
                const response = await fetch(`${API_BASE_URL}/activity/heartbeat`, {
                    method: "POST",
                    headers: { 
                        "Authorization": `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ sessionId: activityState.sessionId })
                });
                
                if (!response.ok) throw new Error("Heartbeat failed");
                
                // Force update the data after successful heartbeat
                await updateActivityData(true);
            } catch (error) {
                console.warn("Heartbeat error:", error);
                clearInterval(window.heartbeatInterval);
                await startActivitySession();
            }
        }, 30000); // Every 30 seconds
    }

    // Nuclear cleanup
    function setupCleanup() {
        const cleanup = async () => {
            if (activityState.sessionId) {
                try {
                    await fetch(`${API_BASE_URL}/activity/end`, {
                        method: "POST",
                        headers: { 
                            "Authorization": `Bearer ${token}`,
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({ sessionId: activityState.sessionId }),
                        keepalive: true
                    });
                } catch (e) {
                    console.error("Cleanup error:", e);
                } finally {
                    activityState.intervals.forEach(clearInterval);
                    activityState.sessionId = null;
                }
            }
        };

        // Multiple cleanup triggers
        window.addEventListener('beforeunload', cleanup);
        window.addEventListener('pagehide', cleanup);
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') cleanup();
        });
    }

    async function fetchActivityData(date) {
        const cacheKey = `activity-${date}`;
        const cached = localStorage.getItem(cacheKey);
        const staleTime = 5 * 60 * 1000; // 5 minutes
        
        if (cached) {
            const { data, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < staleTime) {
            return data; // Use cached if fresh
            }
        }

        try {
            const endpoint = date === new Date().toISOString().split('T')[0] 
            ? `${API_BASE_URL}/activity/today` 
            : `${API_BASE_URL}/activity/date/${date}`;
            
            const response = await fetch(endpoint, {
            headers: { "Authorization": `Bearer ${token}` }
            });

            if (!response.ok) throw new Error("Fetch failed");
            
            const data = await response.json();
            localStorage.setItem(cacheKey, JSON.stringify({
            data,
            timestamp: Date.now()
            }));
            return data;
        } catch (error) {
            if (cached) return JSON.parse(cached).data; // Fallback to stale cache
            throw error;
        }
        }


    async function endActivitySession() {
        if (!activityState.sessionId) return;
        
        try {
            await fetch(`${API_BASE_URL}/activity/end`, {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${token}`,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ sessionId: activityState.sessionId })
            });
        } catch (error) {
            console.error("Error ending session:", error);
        } finally {
            activityState.sessionId = null;
        }
    }

    async function checkActiveSession() {
        try {
            const response = await fetch(`${API_BASE_URL}/activity/active-session`, {
                headers: { "Authorization": `Bearer ${token}` }
            });
            
            if (!response.ok) {
                throw new Error("Failed to check active session");
            }
            
            const data = await response.json();
            if (data.sessionId) {
                activityState.sessionId = data.sessionId;
                startHeartbeat();
                setupCleanup();
            } else {
                // No active session found - start a new one
                await startActivitySession();
            }
        } catch (error) {
            console.error("Error checking active session:", error);
            // Try to start a new session anyway
            await startActivitySession();
        }
    }

    // Replace the existing updateActivityData function with this:
    const updateActivityData = async (forceUpdate = false) => {
        const now = Date.now();
        // Only update if forced or if more than 5 seconds have passed since last update
        if (!forceUpdate && now - activityState.lastUpdate < 5000) return;
        
        try {
            const endpoint = selectedDate === new Date().toISOString().split('T')[0] 
                ? `${API_BASE_URL}/activity/today` 
                : `${API_BASE_URL}/activity/date/${selectedDate}`;
                
            const response = await fetch(endpoint, {
                headers: { 
                    "Authorization": `Bearer ${token}`,
                    "Cache-Control": "no-cache"
                },
                cache: 'no-store'
            });

            if (!response.ok) throw new Error("Failed to fetch activity data");
            
            const data = await response.json();
            cachedData[selectedDate] = data;
            activityState.lastUpdate = now;
            
            renderActivityData(data);
        } catch (error) {
            console.error("Error loading activity data:", error);
            if (!cachedData[selectedDate]) {
                renderActivityGraph([], 0);
            }
        }
    };

    function renderActivityData(data) {
        if (!data || !data.hourlyData) {
            console.error("Invalid data received:", data);
            return;
        }

        // Ensure we have valid data to render
        const validData = {
            hourlyData: data.hourlyData || Array(24).fill({ hour: 0, seconds: 0 }),
            totalSeconds: data.totalSeconds || 0
        };

        renderActivityGraph(validData.hourlyData, validData.totalSeconds);
        renderActivityHistory(validData.hourlyData);

        const currentDateElement = document.getElementById("current-date");
        if (currentDateElement) {
            const [year, month, day] = selectedDate.split('-');
            const now = new Date();
            const timeStr = now.toLocaleTimeString();
            currentDateElement.textContent = `${day}-${month}-${year}, ${timeStr}`;
        }

        // Update total time display with fresh data
        const totalTimeElement = document.getElementById("total-time");
        if (totalTimeElement) {
            const totalSeconds = validData.totalSeconds;
            const hours = Math.floor(totalSeconds / 3600);
            const minutes = Math.floor((totalSeconds % 3600) / 60);
            
            if (hours > 0) {
                totalTimeElement.textContent = `${hours}h ${minutes}m`;
            } else {
                totalTimeElement.textContent = `${minutes}m`;
            }
        }
    }

    // Initial load
    await initDateSelector();
    await checkActiveSession();
    await updateActivityData(true);

    const refreshButton = document.getElementById('refresh-btn');
    if (refreshButton) {
        refreshButton.addEventListener('click', async () => {
            refreshButton.disabled = true;
            refreshButton.innerHTML = '<span class="spinner">↻</span> Refreshing...';
            try {
                await updateActivityData(true);
            } catch (error) {
                console.error("Refresh failed:", error);
            } finally {
                refreshButton.disabled = false;
                refreshButton.textContent = 'Refresh Data';
            }
        });
    }

    // Update every 30 seconds instead of every minute
    setInterval(updateActivityData, 30000);

    // 🔷 Live time updater every second
    // Live time updater
    setInterval(() => {
        const currentDateElement = document.getElementById("current-date");
        if (!currentDateElement) return;

        const [year, month, day] = selectedDate.split('-');
        const now = new Date();
        const timeStr = now.toLocaleTimeString();
        currentDateElement.textContent = `${day}-${month}-${year}, ${timeStr}`;
    }, 1000);

    // Handle tab visibility changes
      document.addEventListener('visibilitychange', async () => {
        if (document.visibilityState === 'visible') {
            await updateActivityData(true); // Force refresh when tab becomes visible
        }
    });
});

 
function getSegmentColors(dataValues) {
    const segmentColors = [];
    const segmentBorders = [];
    
    let cumulativeHours = 0;
    
    for (let i = 0; i < dataValues.length; i++) {
        const minutes = dataValues[i];
        cumulativeHours += minutes / 60;
        
        if (cumulativeHours < 2) {
            // Normal usage - green
            segmentColors.push('rgba(46, 204, 113, 0.2)');
            segmentBorders.push('rgba(46, 204, 113, 1)');
        } else if (cumulativeHours < 3) {
            // Moderate usage - orange
            segmentColors.push('rgba(241, 196, 15, 0.2)');
            segmentBorders.push('rgba(241, 196, 15, 1)');
        } else if (cumulativeHours < 5) {
            // High usage - yellow
            segmentColors.push('rgba(247, 220, 111, 0.2)');
            segmentBorders.push('rgba(247, 220, 111, 1)');
        } else if (cumulativeHours < 6) {
            // Very high usage - light red
            segmentColors.push('rgba(231, 76, 60, 0.2)');
            segmentBorders.push('rgba(231, 76, 60, 1)');
        } else {
            // Excessive usage - dark red
            segmentColors.push('rgba(185, 28, 28, 0.2)');
            segmentBorders.push('rgba(185, 28, 28, 1)');
        }
    }
    
    return { segmentColors, segmentBorders };
}

function renderActivityGraph(hourlyData, totalSeconds) {
    const ctx = document.getElementById('activity-graph').getContext('2d');
    
    // Destroy previous chart instance if it exists
    if (window.activityChart) {
        window.activityChart.destroy();
    }
    
    // Format hours for labels
    const labels = hourlyData.map(item => {
        const hour = item.hour % 12 || 12;
        const ampm = item.hour < 12 ? 'AM' : 'PM';
        return `${hour}${ampm}`;
    });
    
    // Format data values (convert seconds to minutes) and ensure no negative values
    const dataValues = hourlyData.map(item => Math.max(0, item.seconds / 60));
    
    // Get segment colors based on trends
    const { segmentColors, segmentBorders } = getSegmentColors(dataValues);
    
    // Calculate max value for y-axis (rounded up to nearest 30 minutes, minimum 30)
    const maxMinutes = Math.max(30, ...dataValues);
    const maxY = Math.ceil(maxMinutes / 30) * 30;
    
    // Create gradient for the chart
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(142, 68, 173, 0.3)');
    gradient.addColorStop(1, 'rgba(142, 68, 173, 0.1)');
    
    window.activityChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Activity (minutes)',
                data: dataValues,
                backgroundColor: gradient,
                borderColor: 'rgba(142, 68, 173, 1)',
                borderWidth: 2,
                tension: 0.4,
                fill: true,
                pointBackgroundColor: 'rgba(142, 68, 173, 1)',
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                duration: 500 // Shorter animation for updates
            },
            scales: {
                y: {
                    beginAtZero: true,
                    min: 0,
                    max: maxY,
                    ticks: {
                        callback: function(value) {
                            return value + 'm';
                        }
                    },
                    grid: {
                        color: 'rgba(255, 255, 255, 0.1)'
                    }
                },
                x: {
                    grid: {
                        display: false
                    },
                    ticks: {
                        color: 'rgba(255, 255, 255, 0.7)'
                    }
                }
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const minutes = context.raw;
                            const hours = Math.floor(minutes / 60);
                            const remainingMinutes = Math.round(minutes % 60);
                            
                            if (hours > 0) {
                                return `${hours}h ${remainingMinutes}m`;
                            }
                            return `${remainingMinutes}m`;
                        }
                    }
                }
            },
            elements: {
                line: {
                    borderJoinStyle: 'round'
                }
            }
        }
    });
    
    // Update total time display
    updateTotalTimeDisplay(totalSeconds);
}

function updateTotalTimeDisplay(totalSeconds) {
    const totalTimeElement = document.getElementById('total-time');
    if (totalTimeElement) {
        const hours = Math.floor(totalSeconds / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        
        if (hours > 0) {
            totalTimeElement.textContent = `${hours}h ${minutes}m`;
        } else {
            totalTimeElement.textContent = `${minutes}m`;
        }
    }
}

// Update the fetchActivityHistory function
async function fetchActivityHistory() {
    const token = localStorage.getItem("token");
    if (!token) return;

    const historyContainer = document.getElementById('activity-history');
    historyContainer.innerHTML = `
        <tr>
            <td colspan="3" class="py-4 text-center text-gray-400">Loading history...</td>
        </tr>
    `;

    try {
        // Change this endpoint to match your actual API
        const response = await fetch("http://localhost:5002/api/activity/today", {
            headers: {
                "Authorization": `Bearer ${token}`
            }
        });

        if (!response.ok) throw new Error("Failed to fetch activity history");
        
        const data = await response.json();
        
        // Transform the hourly data into history format
        const historyData = data.hourlyData.map(item => ({
        date: new Date().toISOString().split('T')[0], // Today's date
        hour: item.hour, // ✅ Add this line to preserve hour
        seconds: item.seconds
    }));
            
        renderActivityHistory(historyData);
    } catch (error) {
        console.error("Error loading activity history:", error);
        historyContainer.innerHTML = `
            <tr>
                <td colspan="3" class="py-4 text-center text-red-400">Failed to load history</td>
            </tr>
        `;
    }
}

function renderActivityHistory(historyData) {
    const historyContainer = document.getElementById('activity-history');
    historyContainer.innerHTML = '';

    if (!historyData || historyData.length === 0) {
        historyContainer.innerHTML = `
            <div class="col-span-full text-center py-8 text-gray-400">
                No activity history found for ${selectedDate === new Date().toISOString().split('T')[0] ? 'today' : 'this day'}
            </div>
        `;
        return;
    }

    const MAX_SECONDS_PER_HOUR = 3600;
    const MAX_TOTAL_SECONDS_PER_DAY = 24 * 3600;

    const hourlyTotals = {};
    historyData.forEach(item => {
        const hour = item.hour;
        if (!hourlyTotals[hour]) {
            hourlyTotals[hour] = 0;
        }

        let safeSeconds = item.seconds || 0;

        if (safeSeconds > MAX_SECONDS_PER_HOUR) {
            console.warn(`Capping hour ${hour} from ${safeSeconds} → ${MAX_SECONDS_PER_HOUR}`);
            safeSeconds = MAX_SECONDS_PER_HOUR;
        }

        hourlyTotals[hour] += safeSeconds;
    });

    const sortedHours = Object.entries(hourlyTotals)
        .map(([hour, seconds]) => ({ hour: parseInt(hour), seconds }))
        .sort((a, b) => a.hour - b.hour);

    let cumulativeSeconds = 0;
    let cumulativeHours = 0;

    sortedHours.forEach(item => {
        let safeSeconds = item.seconds;

        if (cumulativeSeconds >= MAX_TOTAL_SECONDS_PER_DAY) {
            safeSeconds = 0; // don't add further once capped
        } else {
            cumulativeSeconds += safeSeconds;
            if (cumulativeSeconds > MAX_TOTAL_SECONDS_PER_DAY) {
                cumulativeSeconds = MAX_TOTAL_SECONDS_PER_DAY;
            }
            cumulativeHours = cumulativeSeconds / 3600;
        }

        const hoursThisSlot = Math.floor(safeSeconds / 3600);
        const minutesThisSlot = Math.floor((safeSeconds % 3600) / 60);

        const cumulativeHoursDisplay = Math.floor(cumulativeSeconds / 3600);
        const cumulativeMinutesDisplay = Math.floor((cumulativeSeconds % 3600) / 60);

        let usageClass, statusText;
        if (cumulativeHours < 2) {
            usageClass = 'low-usage';
            statusText = 'Normal Usage';
        } else if (cumulativeHours < 3) {
            usageClass = 'moderate-usage';
            statusText = 'Moderate Usage';
        } else if (cumulativeHours < 5) {
            usageClass = 'high-usage';
            statusText = 'High Usage';
        } else if (cumulativeHours < 6) {
            usageClass = 'very-high-usage';
            statusText = 'Very High Usage';
        } else {
            usageClass = 'extreme-usage';
            statusText = 'Excessive Usage';
        }

        // Improved time display with proper 12-hour format and spacing
        const formatHour = (hour) => {
            const displayHour = hour % 12 || 12;
            const ampm = hour < 12 ? 'AM' : 'PM';
            return `${displayHour} ${ampm}`;
        };

        const timePeriod = `${formatHour(item.hour)} - ${formatHour(item.hour + 1)}`;

        const timeDisplay = hoursThisSlot > 0 
            ? `${hoursThisSlot}h ${minutesThisSlot}m`
            : `${minutesThisSlot}m`;

        const activityCard = document.createElement('div');
        activityCard.className = `activity-card ${usageClass} bg-[#1E1E1E]/70 border border-[#8E44AD]/10`;
        activityCard.innerHTML = `
            <div class="activity-time">${timeDisplay}</div>
            <div class="activity-period">${timePeriod}</div>
            <div class="activity-status">
                ${statusText} (Total: ${cumulativeHoursDisplay}h ${cumulativeMinutesDisplay}m)
            </div>
        `;

        historyContainer.appendChild(activityCard);
    });

}