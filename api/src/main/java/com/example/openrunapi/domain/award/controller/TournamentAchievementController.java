package com.example.openrunapi.domain.award.controller;

import com.example.openrunapi.domain.award.model.dto.TournamentAchievementDtos.GrantRequest;
import com.example.openrunapi.domain.award.model.dto.TournamentAchievementDtos.Response;
import com.example.openrunapi.domain.award.service.TournamentAchievementService;
import com.example.openrunapi.domain.user.model.dto.UserResponse;
import com.example.openrunapi.domain.user.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 외부 대회 입상 기록. 조회는 클럽원, 부여·삭제는 운영진.
 */
@RestController
@RequestMapping("/api/clubs/{clubId}/tournament-achievements")
@RequiredArgsConstructor
public class TournamentAchievementController {

    private final TournamentAchievementService service;
    private final UserService userService;

    private Long currentUserId(UserDetails userDetails) {
        UserResponse me = userService.getCurrentUser(userDetails.getUsername());
        return me.getId();
    }

    @GetMapping
    public ResponseEntity<List<Response>> list(
            @PathVariable Long clubId,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        return ResponseEntity.ok(service.list(clubId, currentUserId(userDetails)));
    }

    @GetMapping("/users/{userId}")
    public ResponseEntity<List<Response>> listForUser(
            @PathVariable Long clubId,
            @PathVariable Long userId,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        return ResponseEntity.ok(service.listForUser(clubId, userId, currentUserId(userDetails)));
    }

    @PostMapping
    public ResponseEntity<Response> grant(
            @PathVariable Long clubId,
            @Valid @RequestBody GrantRequest request,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        Response created = service.grant(clubId, request, currentUserId(userDetails));
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @DeleteMapping("/{achievementId}")
    public ResponseEntity<Void> revoke(
            @PathVariable Long clubId,
            @PathVariable Long achievementId,
            @AuthenticationPrincipal UserDetails userDetails
    ) {
        service.revoke(clubId, achievementId, currentUserId(userDetails));
        return ResponseEntity.noContent().build();
    }
}
