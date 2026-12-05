package com.erp.sirh.security;

import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.security.SignatureException;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "test-secret-key-that-is-long-enough-for-hs256-signing!!";

    private JwtService service(String secret, long expirationMs) {
        JwtService s = new JwtService();
        ReflectionTestUtils.setField(s, "jwtSecret", secret);
        ReflectionTestUtils.setField(s, "jwtExpirationMs", expirationMs);
        return s;
    }

    private UserDetails user(String email) {
        return org.springframework.security.core.userdetails.User.withUsername(email)
            .password("x").authorities(List.of(new SimpleGrantedAuthority("ROLE_RH"))).build();
    }

    @Test
    void generatedTokenIsValidForSameUser() {
        JwtService jwt = service(SECRET, 60_000);
        String token = jwt.generateToken(user("rh@erp.ma"));

        assertThat(jwt.extractUsername(token)).isEqualTo("rh@erp.ma");
        assertThat(jwt.isTokenValid(token, user("rh@erp.ma"))).isTrue();
        assertThat(jwt.isTokenValid(token, user("other@erp.ma"))).isFalse();
    }

    @Test
    void expiredTokenIsRejected() {
        JwtService jwt = service(SECRET, -1_000);
        String token = jwt.generateToken(user("rh@erp.ma"));

        assertThatThrownBy(() -> jwt.isTokenValid(token, user("rh@erp.ma"))).isInstanceOf(ExpiredJwtException.class);
    }

    @Test
    void tokenSignedWithAnotherKeyIsRejected() {
        String token = service(SECRET, 60_000).generateToken(user("rh@erp.ma"));
        JwtService other = service("another-secret-key-that-is-long-enough-for-hs256!!", 60_000);

        assertThatThrownBy(() -> other.extractUsername(token)).isInstanceOf(SignatureException.class);
    }
}
