package com.erp.sirh.security;

import jakarta.servlet.http.HttpServletResponse;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

class LoginRateLimitFilterTest {

    private final LoginRateLimitFilter filter = new LoginRateLimitFilter();

    /** Simule l'authentification : 200 si le mot de passe est bon, 401 sinon. */
    private int attempt(String remoteAddr, String realIp, String forwardedFor, boolean success) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.setRemoteAddr(remoteAddr);
        if (realIp != null) req.addHeader("X-Real-IP", realIp);
        if (forwardedFor != null) req.addHeader("X-Forwarded-For", forwardedFor);
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, (rq, rs) -> {
            if (!success) ((HttpServletResponse) rs).setStatus(401);
        });
        return res.getStatus();
    }

    private int login(String remoteAddr, String realIp, String forwardedFor) throws Exception {
        return attempt(remoteAddr, realIp, forwardedFor, false);
    }

    @Test
    @DisplayName("Au-delà de 10 échecs par minute, la connexion renvoie 429")
    void blocksAfterTenFailedAttempts() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertThat(login("203.0.113.5", null, null)).isEqualTo(401);
        }
        assertThat(login("203.0.113.5", null, null)).isEqualTo(429);
        // même un bon mot de passe est refusé pendant le blocage
        assertThat(attempt("203.0.113.5", null, null, true)).isEqualTo(429);
    }

    @Test
    @DisplayName("Les connexions réussies ne consomment pas le quota (bureau derrière un NAT)")
    void successfulLoginsAreNotCounted() throws Exception {
        for (int i = 0; i < 50; i++) {
            assertThat(attempt("203.0.113.8", null, null, true)).isEqualTo(200);
        }
        for (int i = 0; i < 9; i++) {
            assertThat(login("203.0.113.8", null, null)).isEqualTo(401);
        }
        assertThat(attempt("203.0.113.8", null, null, true)).isEqualTo(200);
    }

    @Test
    @DisplayName("Changer X-Forwarded-For ne contourne pas la limite")
    void spoofedForwardedForIsIgnored() throws Exception {
        for (int i = 0; i < 10; i++) {
            login("172.18.0.4", "198.51.100.7", "10.0.0." + i);
        }
        assertThat(login("172.18.0.4", "198.51.100.7", "10.0.0.99")).isEqualTo(429);
    }

    @Test
    @DisplayName("X-Real-IP est ignoré si la requête ne vient pas du proxy")
    void realIpIgnoredFromPublicAddress() {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.setRemoteAddr("203.0.113.5");
        req.addHeader("X-Real-IP", "1.2.3.4");
        assertThat(filter.extractClientIp(req)).isEqualTo("203.0.113.5");
    }

    @Test
    @DisplayName("X-Real-IP posé par nginx (réseau Docker) identifie le client")
    void realIpTrustedFromProxy() {
        MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
        req.setRemoteAddr("172.18.0.4");
        req.addHeader("X-Real-IP", "198.51.100.7");
        assertThat(filter.extractClientIp(req)).isEqualTo("198.51.100.7");
    }

    @Test
    @DisplayName("Les autres routes ne sont pas limitées")
    void otherRoutesNotLimited() throws Exception {
        for (int i = 0; i < 15; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("GET", "/api/employees");
            req.setRemoteAddr("203.0.113.9");
            MockHttpServletResponse res = new MockHttpServletResponse();
            filter.doFilter(req, res, new MockFilterChain());
            assertThat(res.getStatus()).isEqualTo(200);
        }
    }
}
