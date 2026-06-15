// State Management
let state = {
    notes: [],
    filteredNotes: [],
    selectedNote: null,
    currentCategory: 'all',
    searchQuery: '',
    currentTweetStyle: 'standard', // 'standard', 'hype', 'tldr'
    tweetDrafts: { standard: '', hype: '', tldr: '' }
};

// DOM Elements
const elements = {
    refreshBtn: document.getElementById('refresh-btn'),
    searchInput: document.getElementById('search-input'),
    filtersContainer: document.getElementById('filters-container'),
    statsBadge: document.getElementById('stats-badge'),
    feedLoading: document.getElementById('feed-loading'),
    feedError: document.getElementById('feed-error'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    notesFeed: document.getElementById('notes-feed'),
    
    // Details & Composer
    detailPanel: document.getElementById('detail-panel'),
    detailEmptyState: document.getElementById('detail-empty-state'),
    detailContentState: document.getElementById('detail-content-state'),
    detailTypeBadge: document.getElementById('detail-type-badge'),
    detailDateStr: document.getElementById('detail-date-str'),
    detailExternalLink: document.getElementById('detail-external-link'),
    detailBodyHtml: document.getElementById('detail-body-html'),
    
    // Composer
    charCounter: document.getElementById('char-counter'),
    styleTabs: document.querySelectorAll('.style-tab'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charWarning: document.getElementById('char-warning'),
    tweetPreviewText: document.getElementById('tweet-preview-text'),
    copyTweetBtn: document.getElementById('copy-tweet-btn'),
    shareTweetBtn: document.getElementById('share-tweet-btn'),
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    fetchReleaseNotes();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Refresh & Retry
    elements.refreshBtn.addEventListener('click', () => fetchReleaseNotes(true));
    elements.retryBtn.addEventListener('click', () => fetchReleaseNotes(true));
    
    // Search with debounce
    let searchTimeout;
    elements.searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value.toLowerCase().trim();
            filterAndRender();
        }, 300);
    });
    
    // Category Filters
    elements.filtersContainer.addEventListener('click', (e) => {
        const pill = e.target.closest('.filter-pill');
        if (!pill) return;
        
        // Remove active class from all pills
        elements.filtersContainer.querySelectorAll('.filter-pill').forEach(btn => {
            btn.classList.remove('active');
        });
        
        // Add active class to clicked pill
        pill.classList.add('active');
        state.currentCategory = pill.dataset.category;
        
        filterAndRender();
    });
    
    // Tweet style tabs
    document.querySelectorAll('.style-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('.style-tab').forEach(t => t.classList.remove('active'));
            e.target.classList.add('active');
            
            state.currentTweetStyle = e.target.dataset.style;
            loadTweetStyle();
        });
    });
    
    // Textarea input sync for preview and characters
    elements.tweetTextarea.addEventListener('input', (e) => {
        const text = e.target.value;
        // Update local state draft
        state.tweetDrafts[state.currentTweetStyle] = text;
        updateTweetFeedback(text);
    });
    
    // Copy Tweet Button
    elements.copyTweetBtn.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast("Tweet copied to clipboard!");
        }).catch(err => {
            showToast("Failed to copy text: " + err, true);
        });
    });
    
    // Share Tweet Button
    elements.shareTweetBtn.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        if (text.length > 280) {
            showToast("Draft exceeds 280 characters. Please shorten it.", true);
            return;
        }
        const encodedText = encodeURIComponent(text);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterUrl, '_blank');
    });
}

// Fetch Release Notes
function fetchReleaseNotes(forceRefresh = false) {
    // Show loading state
    elements.feedLoading.classList.remove('hidden');
    elements.notesFeed.classList.add('hidden');
    elements.feedError.classList.add('hidden');
    elements.refreshBtn.classList.add('loading');
    elements.statsBadge.textContent = "Syncing...";
    
    const url = `/api/notes${forceRefresh ? '?refresh=true' : ''}`;
    
    fetch(url)
        .then(response => {
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            if (data.success) {
                state.notes = data.notes;
                filterAndRender();
                if (data.warning) {
                    showToast(data.warning, true);
                }
            } else {
                throw new Error(data.error || "Failed to fetch data");
            }
        })
        .catch(err => {
            console.error("Error fetching release notes:", err);
            elements.errorMessage.textContent = err.message;
            elements.feedError.classList.remove('hidden');
            elements.feedLoading.classList.add('hidden');
            elements.statsBadge.textContent = "Error";
        })
        .finally(() => {
            elements.refreshBtn.classList.remove('loading');
            lucide.createIcons();
        });
}

// Filter and Render
function filterAndRender() {
    // Filter notes
    state.filteredNotes = state.notes.filter(note => {
        // Category Filter
        const matchesCategory = state.currentCategory === 'all' || 
            note.type.toLowerCase().replace(' ', '-') === state.currentCategory;
            
        // Search Filter
        const matchesSearch = !state.searchQuery || 
            note.date.toLowerCase().includes(state.searchQuery) ||
            note.type.toLowerCase().includes(state.searchQuery) ||
            note.text_preview.toLowerCase().includes(state.searchQuery);
            
        return matchesCategory && matchesSearch;
    });
    
    // Update Stats Badge
    elements.statsBadge.textContent = `${state.filteredNotes.length} update${state.filteredNotes.length !== 1 ? 's' : ''}`;
    
    // Hide loading
    elements.feedLoading.classList.add('hidden');
    
    if (state.filteredNotes.length === 0) {
        elements.notesFeed.innerHTML = `
            <div class="loading-state">
                <i data-lucide="info" style="width: 36px; height: 36px; color: var(--text-muted);"></i>
                <p>No release notes matches your criteria.</p>
            </div>
        `;
        elements.notesFeed.classList.remove('hidden');
        lucide.createIcons();
        return;
    }
    
    // Group notes by date
    const grouped = {};
    state.filteredNotes.forEach(note => {
        if (!grouped[note.date]) {
            grouped[note.date] = [];
        }
        grouped[note.date].push(note);
    });
    
    // Render timeline
    let feedHtml = '';
    
    // Sort dates in reverse chronological order
    const dates = Object.keys(grouped).sort((a, b) => {
        // Find date ISO from first element in group
        const dateA = grouped[a][0].date_iso;
        const dateB = grouped[b][0].date_iso;
        return dateB.localeCompare(dateA);
    });
    
    dates.forEach(date => {
        feedHtml += `
            <div class="date-group">
                <div class="date-header">${date}</div>
                <div class="date-updates">
        `;
        
        grouped[date].forEach(note => {
            const isSelected = state.selectedNote && state.selectedNote.id === note.id;
            const categoryClass = getCategoryBadgeClass(note.type);
            
            feedHtml += `
                <div class="update-card ${isSelected ? 'selected' : ''}" data-id="${note.id}">
                    <div class="card-header-row">
                        <span class="badge ${categoryClass}">${note.type}</span>
                        <button class="quick-tweet-btn" data-id="${note.id}" title="Quick select & Tweet">
                            <i data-lucide="twitter" style="width: 15px; height: 15px;"></i>
                        </button>
                    </div>
                    <div class="card-preview-text">${note.text_preview}</div>
                </div>
            `;
        });
        
        feedHtml += `
                </div>
            </div>
        `;
    });
    
    elements.notesFeed.innerHTML = feedHtml;
    elements.notesFeed.classList.remove('hidden');
    
    // Rebind Click events to cards
    document.querySelectorAll('.update-card').forEach(card => {
        card.addEventListener('click', (e) => {
            // If user clicked quick tweet button, let's still select
            const noteId = card.dataset.id;
            selectNote(noteId);
        });
    });
    
    // Rebind Quick Tweet Buttons
    document.querySelectorAll('.quick-tweet-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation(); // Don't trigger outer card selection twice redundantly
            const noteId = btn.dataset.id;
            selectNote(noteId);
            // Scroll right panel into view on mobile
            if (window.innerWidth <= 1024) {
                elements.detailPanel.scrollIntoView({ behavior: 'smooth' });
            }
        });
    });
    
    lucide.createIcons();
    
    // Maintain active card selection visually if it still exists in the list
    if (state.selectedNote) {
        const selectedCard = document.querySelector(`.update-card[data-id="${state.selectedNote.id}"]`);
        if (selectedCard) {
            selectedCard.classList.add('selected');
        }
    }
}

// Select a Note
function selectNote(noteId) {
    const note = state.notes.find(n => n.id === noteId);
    if (!note) return;
    
    state.selectedNote = note;
    
    // Update visual selection in list
    document.querySelectorAll('.update-card').forEach(card => {
        card.classList.remove('selected');
    });
    const selectedCard = document.querySelector(`.update-card[data-id="${noteId}"]`);
    if (selectedCard) {
        selectedCard.classList.add('selected');
    }
    
    // Generate Tweet drafts for this note
    generateTweetsForNote(note);
    
    // Update details UI
    elements.detailTypeBadge.className = `badge ${getCategoryBadgeClass(note.type)}`;
    elements.detailTypeBadge.textContent = note.type;
    elements.detailDateStr.textContent = note.date;
    elements.detailExternalLink.href = note.link;
    elements.detailBodyHtml.innerHTML = note.content;
    
    // Hide empty state, show content state
    elements.detailEmptyState.classList.add('hidden');
    elements.detailContentState.classList.remove('hidden');
    
    // Load active Tweet style
    loadTweetStyle();
    
    lucide.createIcons();
}

// Helper to determine badge color class
function getCategoryBadgeClass(type) {
    const typeLower = type.toLowerCase();
    if (typeLower.includes('feature')) return 'badge-feature';
    if (typeLower.includes('change')) return 'badge-change';
    if (typeLower.includes('deprecat')) return 'badge-deprecated';
    if (typeLower.includes('issue') || typeLower.includes('bug') || typeLower.includes('fail')) return 'badge-known-issue';
    return 'badge-general';
}

// Generate Tweets for Note
function generateTweetsForNote(note) {
    const link = note.link;
    const date = note.date;
    const type = note.type;
    const desc = note.text_preview;

    // Standard Template: "🆕 BigQuery Update (June 15, 2026) - Feature:\n\n{desc}\n\nRead more: {link} #BigQuery #GoogleCloud"
    const stdPrefix = `🆕 BigQuery Update (${date}) - ${type}:\n\n`;
    const stdSuffix = `\n\nRead more: ${link} #BigQuery #GoogleCloud`;
    const stdMaxDesc = 280 - (stdPrefix.length + stdSuffix.length);
    const stdDesc = desc.length > stdMaxDesc ? desc.substring(0, stdMaxDesc - 3) + '...' : desc;
    state.tweetDrafts.standard = `${stdPrefix}${stdDesc}${stdSuffix}`;

    // Hype/Enthusiast Template: "Interesting update in BigQuery ({date}) 🚀\n\nCategory: {type}\n\n{desc}\n\nCheck it out here: {link} #GoogleCloud"
    const hypePrefix = `Interesting update in BigQuery (${date}) 🚀\n\nCategory: ${type}\n\n`;
    const hypeSuffix = `\n\nCheck it out: ${link} #GoogleCloud`;
    const hypeMaxDesc = 280 - (hypePrefix.length + hypeSuffix.length);
    const hypeDesc = desc.length > hypeMaxDesc ? desc.substring(0, hypeMaxDesc - 3) + '...' : desc;
    state.tweetDrafts.hype = `${hypePrefix}${hypeDesc}${hypeSuffix}`;

    // TL;DR Template: "BigQuery release ({date}): {type} - {desc} {link} #BigQuery"
    const tldrPrefix = `BigQuery release (${date}): ${type} - `;
    const tldrSuffix = ` ${link} #BigQuery`;
    const tldrMaxDesc = 280 - (tldrPrefix.length + tldrSuffix.length);
    const tldrDesc = desc.length > tldrMaxDesc ? desc.substring(0, tldrMaxDesc - 3) + '...' : desc;
    state.tweetDrafts.tldr = `${tldrPrefix}${tldrDesc}${tldrSuffix}`;
}

// Load current style draft into composer textarea
function loadTweetStyle() {
    const text = state.tweetDrafts[state.currentTweetStyle];
    elements.tweetTextarea.value = text;
    updateTweetFeedback(text);
}

// Update character counter and live X Preview
function updateTweetFeedback(text) {
    const len = text.length;
    elements.charCounter.textContent = `${len} / 280`;
    
    // Check limit
    if (len > 280) {
        elements.charCounter.classList.add('error');
        elements.charWarning.classList.remove('hidden');
        elements.shareTweetBtn.disabled = true;
    } else {
        elements.charCounter.classList.remove('error');
        elements.charWarning.classList.add('hidden');
        elements.shareTweetBtn.disabled = false;
    }
    
    // Live preview text sync (handling newline breaks properly)
    elements.tweetPreviewText.textContent = text;
}

// Show Toast message
function showToast(message, isWarning = false) {
    elements.toastMessage.textContent = message;
    
    const toastIcon = elements.toast.querySelector('.toast-icon');
    if (isWarning) {
        toastIcon.setAttribute('data-lucide', 'alert-triangle');
        toastIcon.style.color = 'var(--color-change)';
    } else {
        toastIcon.setAttribute('data-lucide', 'check-circle');
        toastIcon.style.color = 'var(--color-feature)';
    }
    lucide.createIcons();
    
    elements.toast.classList.remove('hidden');
    
    // Clear previous timeouts if click-spammed
    if (window.toastTimeout) {
        clearTimeout(window.toastTimeout);
    }
    
    window.toastTimeout = setTimeout(() => {
        elements.toast.classList.add('hidden');
    }, 4000);
}
