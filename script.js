/* ============================================================
   STB BANK - JAVASCRIPT INTELLIGENT
   Validation, animations, localStorage, logique métier
   ============================================================ */

// ==================== CONFIGURATION ====================
const CONFIG = {
    STORAGE_KEYS: {
        TICKETS: 'stb_tickets',
        RDVS: 'stb_rdvs',
        CONTACTS: 'stb_contacts'
    },
    BUREAUX: [
        { id: 'guichet', label: '🏢 Guichet', code: 'G' },
        { id: 'chef', label: '👔 Chef d\'Agence', code: 'C' },
        { id: 'souschef', label: '👔 Sous-Chef', code: 'S' },
        { id: 'charge', label: '👔 Chargé Client', code: 'CC' }
    ],
    MOTIFS: [
        'Dépôt/Retrait d\'argent',
        'Ouverture de compte',
        'Demande de carte bancaire',
        'Crédit immobilier',
        'Crédit auto',
        'Conseil financier',
        'Assurance',
        'Réclamation',
        'Autre'
    ]
};

// ==================== UTILITAIRES ====================
function getData(key) {
    try {
        return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
        return [];
    }
}

function setData(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
}

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}

function formatDate(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleDateString('fr-FR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
    });
}

function formatTime(dateStr) {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit'
    });
}

function formatDateTime(dateStr) {
    return formatDate(dateStr) + ' à ' + formatTime(dateStr);
}

function getBureauCode(bureauId) {
    const bureau = CONFIG.BUREAUX.find(b => b.id === bureauId);
    return bureau ? bureau.code : 'G';
}

function getBureauLabel(bureauId) {
    const bureau = CONFIG.BUREAUX.find(b => b.id === bureauId);
    return bureau ? bureau.label : 'Guichet';
}

// ==================== TOAST NOTIFICATIONS ====================
function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer') || (() => {
        const div = document.createElement('div');
        div.id = 'toastContainer';
        div.className = 'toast-container';
        document.body.appendChild(div);
        return div;
    })();

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(50px)';
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ==================== SYSTÈME DE FILE D'ATTENTE ====================
const TicketSystem = {
    getTickets() {
        return getData(CONFIG.STORAGE_KEYS.TICKETS);
    },

    saveTickets(tickets) {
        setData(CONFIG.STORAGE_KEYS.TICKETS, tickets);
    },

    getNextNumber(bureauId) {
        const tickets = this.getTickets();
        const code = getBureauCode(bureauId);
        const today = new Date().toDateString();
        const todayTickets = tickets.filter(t =>
            t.bureau === bureauId &&
            new Date(t.date).toDateString() === today
        );
        return todayTickets.length + 1;
    },

    createTicket(data) {
        const tickets = this.getTickets();
        const number = this.getNextNumber(data.bureau);
        const code = getBureauCode(data.bureau);
        const ticket = {
            id: generateId(),
            number: number,
            code: code,
            fullNumber: `${code}-${String(number).padStart(3, '0')}`,
            name: data.name.trim(),
            telephone: data.telephone.trim(),
            bureau: data.bureau,
            bureauLabel: getBureauLabel(data.bureau),
            motif: data.motif,
            date: new Date().toISOString(),
            status: 'waiting', // waiting, calling, served
            position: 0
        };
        tickets.push(ticket);
        this.saveTickets(tickets);
        return ticket;
    },

    getTicketsByBureau(bureauId) {
        return this.getTickets().filter(t => t.bureau === bureauId);
    },

    getWaitingTickets(bureauId) {
        return this.getTicketsByBureau(bureauId).filter(t => t.status === 'waiting');
    },

    getCallingTickets(bureauId) {
        return this.getTicketsByBureau(bureauId).filter(t => t.status === 'calling');
    },

    getServedTickets(bureauId) {
        return this.getTicketsByBureau(bureauId).filter(t => t.status === 'served');
    },

    callNext(bureauId) {
        const tickets = this.getTickets();
        const waiting = tickets.filter(t => t.bureau === bureauId && t.status === 'waiting');
        if (waiting.length === 0) return null;

        waiting.sort((a, b) => new Date(a.date) - new Date(b.date));
        const next = waiting[0];

        const updated = tickets.map(t => {
            if (t.id === next.id) {
                return { ...t, status: 'calling' };
            }
            return t;
        });
        this.saveTickets(updated);
        return next;
    },

    serveTicket(id) {
        const tickets = this.getTickets();
        const updated = tickets.map(t => {
            if (t.id === id) {
                return { ...t, status: 'served' };
            }
            return t;
        });
        this.saveTickets(updated);
    },

    resetBureau(bureauId) {
        const tickets = this.getTickets();
        const today = new Date().toDateString();
        const kept = tickets.filter(t =>
            t.bureau !== bureauId ||
            (t.status === 'served' && new Date(t.date).toDateString() === today)
        );
        this.saveTickets(kept);
    },

    getStats(bureauId) {
        const all = this.getTicketsByBureau(bureauId);
        const waiting = all.filter(t => t.status === 'waiting');
        const calling = all.filter(t => t.status === 'calling');
        const served = all.filter(t => t.status === 'served');
        return { all: all.length, waiting: waiting.length, calling: calling.length, served: served.length };
    }
};

// ==================== SYSTÈME DE RENDEZ-VOUS ====================
const RDVSystem = {
    getRDVs() {
        return getData(CONFIG.STORAGE_KEYS.RDVS);
    },

    saveRDVs(rdvs) {
        setData(CONFIG.STORAGE_KEYS.RDVS, rdvs);
    },

    createRDV(data) {
        const rdvs = this.getRDVs();
        const rdv = {
            id: generateId(),
            name: data.name.trim(),
            telephone: data.telephone.trim(),
            email: data.email ? data.email.trim() : '',
            date: data.date,
            motif: data.motif,
            message: data.message ? data.message.trim() : '',
            createdAt: new Date().toISOString(),
            status: 'pending' // pending, confirmed, cancelled
        };
        rdvs.push(rdv);
        this.saveRDVs(rdvs);
        return rdv;
    },

    getPendingRDVs() {
        return this.getRDVs().filter(r => r.status === 'pending');
    },

    getConfirmedRDVs() {
        return this.getRDVs().filter(r => r.status === 'confirmed');
    },

    confirmRDV(id) {
        const rdvs = this.getRDVs();
        const updated = rdvs.map(r => {
            if (r.id === id) return { ...r, status: 'confirmed' };
            return r;
        });
        this.saveRDVs(updated);
    },

    cancelRDV(id) {
        const rdvs = this.getRDVs();
        const updated = rdvs.map(r => {
            if (r.id === id) return { ...r, status: 'cancelled' };
            return r;
        });
        this.saveRDVs(updated);
    },

    deleteRDV(id) {
        const rdvs = this.getRDVs();
        const filtered = rdvs.filter(r => r.id !== id);
        this.saveRDVs(filtered);
    },

    getStats() {
        const all = this.getRDVs();
        const pending = all.filter(r => r.status === 'pending');
        const confirmed = all.filter(r => r.status === 'confirmed');
        const cancelled = all.filter(r => r.status === 'cancelled');
        return { all: all.length, pending: pending.length, confirmed: confirmed.length, cancelled: cancelled.length };
    }
};

// ==================== SIMULATEUR DE CRÉDIT ====================
const CreditSimulator = {
    calculate(montant, duree, taux) {
        const monthlyRate = taux / 100 / 12;
        const months = duree;

        if (monthlyRate === 0 || isNaN(monthlyRate)) {
            const mensualite = montant / months;
            return {
                mensualite: Math.round(mensualite * 100) / 100,
                total: Math.round(montant * 100) / 100,
                interets: 0
            };
        }

        const mensualite = montant * monthlyRate * Math.pow(1 + monthlyRate, months) /
            (Math.pow(1 + monthlyRate, months) - 1);
        const total = mensualite * months;
        const interets = total - montant;

        return {
            mensualite: Math.round(mensualite * 100) / 100,
            total: Math.round(total * 100) / 100,
            interets: Math.round(interets * 100) / 100
        };
    },

    generateAmortissement(montant, duree, taux) {
        const monthlyRate = taux / 100 / 12;
        const months = duree;

        if (monthlyRate === 0 || isNaN(monthlyRate)) {
            const mensualite = montant / months;
            let reste = montant;
            const tableau = [];
            for (let i = 1; i <= months; i++) {
                const capital = mensualite;
                reste -= capital;
                tableau.push({
                    mois: i,
                    mensualite: Math.round(mensualite * 100) / 100,
                    interet: 0,
                    capital: Math.round(capital * 100) / 100,
                    reste: Math.round(Math.max(reste, 0) * 100) / 100
                });
            }
            return tableau;
        }

        const mensualite = montant * monthlyRate * Math.pow(1 + monthlyRate, months) /
            (Math.pow(1 + monthlyRate, months) - 1);
        let reste = montant;
        const tableau = [];

        for (let i = 1; i <= months; i++) {
            const interet = reste * monthlyRate;
            const capital = mensualite - interet;
            reste -= capital;
            tableau.push({
                mois: i,
                mensualite: Math.round(mensualite * 100) / 100,
                interet: Math.round(interet * 100) / 100,
                capital: Math.round(capital * 100) / 100,
                reste: Math.round(Math.max(reste, 0) * 100) / 100
            });
        }
        return tableau;
    }
};

// ==================== ANIMATIONS AU SCROLL ====================
function initScrollAnimations() {
    const elements = document.querySelectorAll('.fade-up');

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('visible');
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    });

    elements.forEach(el => observer.observe(el));
}

// ==================== HEADER SCROLL EFFECT ====================
function initHeaderScroll() {
    const header = document.querySelector('header');
    let lastScroll = 0;

    window.addEventListener('scroll', () => {
        const currentScroll = window.pageYOffset;

        if (currentScroll > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }

        lastScroll = currentScroll;
    });
}

// ==================== MENU MOBILE ====================
function initMobileMenu() {
    const btn = document.querySelector('.mobile-menu-btn');
    const nav = document.querySelector('nav');

    if (btn && nav) {
        btn.addEventListener('click', () => {
            btn.classList.toggle('active');
            nav.classList.toggle('open');
        });

        // Fermer au clic sur un lien
        nav.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                btn.classList.remove('active');
                nav.classList.remove('open');
            });
        });
    }
}

// ==================== MODAL SYSTEM ====================
function openModal(content) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay active';
    overlay.id = 'dynamicModal';

    overlay.innerHTML = `
        <div class="modal">
            <button class="modal-close" onclick="closeModal()">✕</button>
            ${content}
        </div>
    `;

    document.body.appendChild(overlay);

    // Fermer au clic sur l'overlay
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeModal();
    });

    // Fermer avec ESC
    document.addEventListener('keydown', closeModalOnEsc);
}

function closeModal() {
    const modal = document.getElementById('dynamicModal');
    if (modal) {
        modal.remove();
        document.removeEventListener('keydown', closeModalOnEsc);
    }
}

function closeModalOnEsc(e) {
    if (e.key === 'Escape') closeModal();
}

// ==================== COMPTEUR ANIMÉ ====================
function animateCounter(element, target, duration = 2000) {
    const start = 0;
    const startTime = performance.now();

    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = Math.round(eased * target);

        element.textContent = current.toLocaleString();

        if (progress < 1) {
            requestAnimationFrame(update);
        }
    }

    requestAnimationFrame(update);
}

// ==================== INITIALISATION GLOBALE ====================
document.addEventListener('DOMContentLoaded', function() {
    // Initialiser les composants
    initHeaderScroll();
    initMobileMenu();
    initScrollAnimations();

    // Mettre à jour l'année dans le footer
    const yearSpan = document.getElementById('current-year');
    if (yearSpan) {
        yearSpan.textContent = new Date().getFullYear();
    }

    // Animer les compteurs
    document.querySelectorAll('.counter').forEach(el => {
        const target = parseInt(el.dataset.target);
        if (target) {
            const observer = new IntersectionObserver((entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        animateCounter(el, target);
                        observer.unobserve(el);
                    }
                });
            });
            observer.observe(el);
        }
    });

    console.log('🏦 STB BANK - Site chargé avec succès !');
    console.log('💡 Version 2.0 - Design Intelligent');
});

// ==================== EXPORT GLOBAL ====================
window.TicketSystem = TicketSystem;
window.RDVSystem = RDVSystem;
window.CreditSimulator = CreditSimulator;
window.openModal = openModal;
window.closeModal = closeModal;
window.showToast = showToast;
window.formatDate = formatDate;
window.formatTime = formatTime;
window.formatDateTime = formatDateTime;
window.getBureauLabel = getBureauLabel;
window.CONFIG = CONFIG;