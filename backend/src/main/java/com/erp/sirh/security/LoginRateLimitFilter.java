package com.erp.sirh.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class LoginRateLimitFilter extends OncePerRequestFilter {

    static final int MAX_FAILED_ATTEMPTS = 10;
    private static final long WINDOW_SECONDS = 60L;

    private record AttemptWindow(int count, long windowStartEpoch) {}

    private final Map<String, AttemptWindow> attempts = new ConcurrentHashMap<>();

    /**
     * Seuls les échecs de connexion sont comptés : au-delà de {@value #MAX_FAILED_ATTEMPTS} échecs
     * en {@value #WINDOW_SECONDS} s depuis une même adresse, la connexion renvoie 429. Les connexions
     * réussies ne consomment pas le quota, sinon un bureau entier derrière une même IP (NAT)
     * serait bloqué dès 10 connexions légitimes par minute.
     */
    @Override
    protected void doFilterInternal(
        HttpServletRequest request,
        HttpServletResponse response,
        FilterChain filterChain
    ) throws ServletException, IOException {
        if (!"POST".equalsIgnoreCase(request.getMethod()) || !"/api/auth/login".equals(request.getRequestURI())) {
            filterChain.doFilter(request, response);
            return;
        }

        String clientIp = extractClientIp(request);
        long now = Instant.now().getEpochSecond();
        evictExpired(now);

        AttemptWindow current = attempts.get(clientIp);
        if (current != null && (now - current.windowStartEpoch()) < WINDOW_SECONDS
            && current.count() >= MAX_FAILED_ATTEMPTS) {
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding("UTF-8");
            response.getWriter().write("{\"message\":\"Trop de tentatives de connexion échouées. Réessayez dans 1 minute.\"}");
            return;
        }

        filterChain.doFilter(request, response);

        int status = response.getStatus();
        if (status == HttpStatus.UNAUTHORIZED.value() || status == HttpStatus.FORBIDDEN.value()
            || status == HttpStatus.BAD_REQUEST.value()) {
            attempts.compute(clientIp, (ip, w) -> (w == null || (now - w.windowStartEpoch()) >= WINDOW_SECONDS)
                ? new AttemptWindow(1, now)
                : new AttemptWindow(w.count() + 1, w.windowStartEpoch()));
        }
    }

    /**
     * Adresse IP du client. Derrière nginx, X-Real-IP est fixé par le proxy à partir de
     * l'adresse de connexion ($remote_addr) et ne peut pas être choisi par le client.
     * L'en-tête n'est pris en compte que si la requête arrive d'une adresse locale ou
     * privée (le proxy dans le réseau Docker). X-Forwarded-For n'est pas utilisé : son
     * premier élément vient du client et permettrait de contourner la limite.
     */
    String extractClientIp(HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        String realIp = request.getHeader("X-Real-IP");
        if (realIp != null && !realIp.isBlank() && isTrustedProxy(remote)) {
            return realIp.trim();
        }
        return remote;
    }

    private static boolean isTrustedProxy(String address) {
        // Uniquement des adresses littérales (IPv4/IPv6) : getByName ne fait alors aucune résolution DNS.
        if (address == null || !address.matches("[0-9a-fA-F:.]+")) {
            return false;
        }
        try {
            InetAddress addr = InetAddress.getByName(address);
            return addr.isLoopbackAddress() || addr.isSiteLocalAddress();
        } catch (UnknownHostException e) {
            return false;
        }
    }

    /** Supprime les fenêtres expirées pour éviter que la map ne grossisse indéfiniment. */
    private void evictExpired(long now) {
        if (attempts.size() > 10_000) {
            attempts.entrySet().removeIf(e -> (now - e.getValue().windowStartEpoch()) >= WINDOW_SECONDS);
        }
    }
}
