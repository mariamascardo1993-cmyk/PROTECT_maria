(function () {
    'use strict';
    const scriptUrl = document.currentScript.src;
    const mobileUrl = new URL('../../Protect_mobile/mobileapp/mobile.html', scriptUrl);
    const startupUrl = new URL('../../Protect_mobile/mobileapp/startup.html', scriptUrl);
    const signInUrl = new URL('../signin/sign-in.html', scriptUrl).href;
    const profileUrl = new URL('../profile/profile.html', scriptUrl).href;
    const inMobileApp = location.pathname.startsWith(new URL('./', mobileUrl).pathname);
    const auth = window.ProtectAuth;
    let accountControlsReady = false;
    let signingOut = false;

    function redirect(reason) {
        const destination = new URL(inMobileApp ? startupUrl.href : signInUrl);
        if (reason) destination.searchParams.set('auth_error', reason);
        location.replace(destination.href);
    }
    function bindSignOut(button, status) {
        const label = button.textContent;
        button.addEventListener('click', async () => {
            if (signingOut) return;
            signingOut = true;
            status.textContent = '';
            button.disabled = true;
            button.textContent = 'Logging out...';
            try {
                const { error } = await auth.client.auth.signOut({ scope: 'local' });
                if (error) throw error;
                try {
                    sessionStorage.removeItem('protect-demo-records-v1');
                    sessionStorage.removeItem('protect-records-v2');
                    sessionStorage.removeItem('protect-walk-ins-v1');
                } catch (error) { /* Browser storage is optional. */ }
                redirect();
            } catch (error) {
                status.textContent = 'Sign-out failed. Check your connection and try again.';
                signingOut = false;
                button.disabled = false;
                button.textContent = label;
            }
        });
    }

    function profileImageUrl(user) {
        if (user.id) {
            try {
                const savedPicture = localStorage.getItem(`protect-profile-picture:${user.id}`);
                if (savedPicture?.length <= 180000 &&
                    /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(savedPicture)) return savedPicture;
            } catch (error) {
                console.error('Unable to read the saved profile picture.', error);
            }
        }

        const metadata = user.user_metadata || {};
        const candidate = metadata.avatar_url || metadata.picture || metadata.photo_url;
        if (typeof candidate !== 'string' || !candidate.trim()) return null;
        if (candidate.length <= 180000 &&
            /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(candidate)) return candidate;
        try {
            const url = new URL(candidate, location.origin);
            return url.protocol === 'https:' || url.origin === location.origin ? url.href : null;
        } catch {
            return null;
        }
    }

    function profileInitials(user, email) {
        const name = user.user_metadata?.full_name || user.user_metadata?.name;
        if (typeof name !== 'string' || !name.trim()) return email.slice(0, 2).toUpperCase();
        const words = name.trim().split(/\s+/);
        const initials = words.length > 1
            ? words[0][0] + words[words.length - 1][0]
            : words[0].slice(0, 2);
        return initials.toUpperCase();
    }

    function updateProfileAvatar(user, email) {
        const avatar = document.querySelector('.avatar, .sidebar-avatar');
        if (!avatar) return;
        avatar.textContent = profileInitials(user, email);
        const src = profileImageUrl(user);
        if (!src) return;

        const image = document.createElement('img');
        image.src = src;
        image.alt = '';
        image.referrerPolicy = 'no-referrer';
        image.addEventListener('load', () => image.classList.add('is-loaded'), { once: true });
        image.addEventListener('error', () => image.remove(), { once: true });
        avatar.append(image);
    }

    function setupSidebarHover() {
        const sidebar = document.querySelector('.sidebar');
        const usesIconRail = [...document.querySelectorAll('link[rel="stylesheet"]')]
            .some(link => link.href.includes('system-sidebar.css'));
        if (inMobileApp || !sidebar || !usesIconRail) return;

        sidebar.querySelectorAll('.nav-link[title]').forEach(link => {
            link.removeAttribute('title');
        });

        const desktop = window.matchMedia('(min-width: 651px)');
        const expandedStateKey = 'protect-desktop-sidebar-expanded';
        let restoreExpanded = false;
        try {
            const storedAt = Number(sessionStorage.getItem(expandedStateKey));
            restoreExpanded = Number.isFinite(storedAt) && Date.now() - storedAt < 5000;
            sessionStorage.removeItem(expandedStateKey);
        } catch (error) {
            console.warn('Could not restore the sidebar state after navigation.', error);
        }

        const scrim = document.createElement('div');
        scrim.className = 'sidebar-scrim';
        scrim.setAttribute('aria-hidden', 'true');
        document.body.append(scrim);

        let hoverTimer;
        let collapseTimer;
        let restoredFromNavigation = restoreExpanded && desktop.matches;
        let pointerInside = restoredFromNavigation;
        const finishCollapse = () => {
            sidebar.classList.remove('is-expanded', 'is-collapsing');
        };
        const collapse = immediate => {
            window.clearTimeout(hoverTimer);
            document.body.classList.remove('sidebar-expanded');
            if (!sidebar.classList.contains('is-expanded')) {
                window.clearTimeout(collapseTimer);
                sidebar.classList.remove('is-collapsing');
                return;
            }
            if (immediate || !desktop.matches) {
                window.clearTimeout(collapseTimer);
                finishCollapse();
                return;
            }
            if (sidebar.classList.contains('is-collapsing')) return;
            sidebar.classList.add('is-collapsing');
            collapseTimer = window.setTimeout(finishCollapse, 300);
        };
        const expand = () => {
            window.clearTimeout(collapseTimer);
            sidebar.classList.remove('is-collapsing');
            sidebar.classList.add('is-expanded');
            document.body.classList.add('sidebar-expanded');
        };

        if (pointerInside) {
            expand();
        }

        sidebar.addEventListener('pointerenter', event => {
            if (!desktop.matches || event.pointerType === 'touch') return;
            pointerInside = true;
            window.clearTimeout(hoverTimer);
            hoverTimer = window.setTimeout(() => {
                if (!pointerInside || !desktop.matches) return;
                expand();
            }, 300);
        });

        sidebar.addEventListener('pointerleave', () => {
            pointerInside = false;
            collapse();
        });

        sidebar.addEventListener('click', event => {
            const link = event.target.closest('a[href]');
            if (!link || !sidebar.contains(link) || !sidebar.classList.contains('is-expanded')) return;
            try {
                sessionStorage.setItem(expandedStateKey, String(Date.now()));
            } catch (error) {
                console.warn('Could not preserve the sidebar state during navigation.', error);
            }
        });

        document.addEventListener('pointermove', event => {
            if (!restoredFromNavigation || !sidebar.classList.contains('is-expanded')) return;
            if (event.clientX >= 270) {
                restoredFromNavigation = false;
                pointerInside = false;
                collapse();
            }
        });

        window.addEventListener('protect-auth-ready', () => {
            window.requestAnimationFrame(() => {
                if (!desktop.matches || !sidebar.matches(':hover')) return;
                pointerInside = true;
                window.clearTimeout(hoverTimer);
                expand();
            });
        }, { once: true });

        desktop.addEventListener('change', event => {
            if (!event.matches) {
                restoredFromNavigation = false;
                pointerInside = false;
                collapse(true);
            }
        });
    }

    function setupAccountControls() {
        if (accountControlsReady) return;
        accountControlsReady = true;
        const profileSignOut = document.querySelector('[data-profile-sign-out]');
        const footer = document.querySelector('.sidebar-footer');
        const account = footer?.querySelector('.officer');
        if (account) {
            const link = document.createElement('a');
            link.className = account.className;
            link.href = profileUrl;
            link.setAttribute('aria-label', 'My profile');
            if (profileSignOut) link.setAttribute('aria-current', 'page');
            link.append(...account.childNodes);
            account.replaceWith(link);
        }

        const navigation = document.querySelector('.navigation');
        if (navigation) {
            const link = document.createElement('a');
            const mobile = window.matchMedia('(max-width: 650px)');
            link.className = 'nav-link';
            link.href = profileUrl;
            link.textContent = 'My profile';
            if (profileSignOut) link.setAttribute('aria-current', 'page');
            const update = () => { link.style.display = mobile.matches ? '' : 'none'; };
            update();
            mobile.addEventListener('change', update);
            navigation.append(link);
        }

        if (profileSignOut) {
            bindSignOut(profileSignOut, document.querySelector('[data-sign-out-error]'));
        } else if (footer) {
            const status = document.createElement('p');
            status.setAttribute('role', 'alert');
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = 'Sign out';
            button.className = 'nav-link';
            bindSignOut(button, status);
            footer.append(button, status);
        }
    }

    setupSidebarHover();

    async function check() {
        if (!auth || auth.error || !auth.client) { redirect('configuration'); return; }
        try {
            const { data, error } = await auth.client.auth.getUser();
            if (error || !data.user) { redirect('session'); return; }
            const { data: profile, error: profileError } = await auth.client
                .from('official_profiles').select('role,is_active').eq('id', data.user.id).maybeSingle();
            if (profileError) { redirect('connection'); return; }
            if (profile?.role === 'mobile_walk_ins' && !inMobileApp) {
                location.replace(mobileUrl.href);
                return;
            }
            window.ProtectCurrentUser = data.user;
            window.ProtectCurrentProfile = profile;
            const email = data.user.email || 'Signed-in account';
            document.querySelectorAll('.officer-name, [data-account-email]').forEach(name => {
                name.textContent = email;
            });
            if (!inMobileApp) updateProfileAvatar(data.user, email);
            setupAccountControls();
            window.dispatchEvent(new Event('protect-auth-ready'));
            document.documentElement.classList.remove('auth-pending');
        } catch (error) { redirect('connection'); }
    }
    if (auth && auth.client) {
        auth.client.auth.onAuthStateChange(event => {
            if (event === 'SIGNED_OUT') redirect();
        });
    }
    window.addEventListener('pageshow', event => { if (event.persisted) { document.documentElement.classList.add('auth-pending'); check(); } });
    check();
})();
