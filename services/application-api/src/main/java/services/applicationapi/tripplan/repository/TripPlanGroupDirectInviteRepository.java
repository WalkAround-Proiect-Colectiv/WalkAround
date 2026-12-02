package services.applicationapi.tripplan.repository;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import services.applicationapi.tripplan.model.TripPlanGroupDirectInvite;
import services.applicationapi.user.model.User;

public interface TripPlanGroupDirectInviteRepository extends Repository<TripPlanGroupDirectInvite, UUID> {

    TripPlanGroupDirectInvite save(TripPlanGroupDirectInvite invite);

    void flush();

    Optional<TripPlanGroupDirectInvite> findById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select invite from TripPlanGroupDirectInvite invite where invite.id = :id")
    Optional<TripPlanGroupDirectInvite> findByIdForUpdate(@Param("id") UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
            select invite from TripPlanGroupDirectInvite invite
            where invite.group.id = :groupId and invite.invitedUser.id = :userId and invite.status = 'PENDING'""")
    Optional<TripPlanGroupDirectInvite> findPendingForUpdate(@Param("groupId") UUID groupId,
                                                            @Param("userId") UUID userId);

    @Query("""
            select count(invite) from TripPlanGroupDirectInvite invite
            where invite.group.id = :groupId and invite.status = 'PENDING' and invite.expiresAt > :now""")
    long countWaiting(@Param("groupId") UUID groupId, @Param("now") Instant now);

    @Query("""
            select invite from TripPlanGroupDirectInvite invite join fetch invite.invitedUser
            where invite.group.id = :groupId and invite.status = 'PENDING' and invite.expiresAt > :now
            order by invite.createdAt desc""")
    List<TripPlanGroupDirectInvite> findWaitingForGroup(@Param("groupId") UUID groupId, @Param("now") Instant now);

    @Query("""
            select invite from TripPlanGroupDirectInvite invite join fetch invite.group left join fetch invite.invitedBy
            where invite.invitedUser.id = :userId and invite.status = 'PENDING' and invite.expiresAt > :now
            order by invite.createdAt desc""")
    List<TripPlanGroupDirectInvite> findWaitingForUser(@Param("userId") UUID userId, @Param("now") Instant now,
                                                       Pageable page);

    @Query("select u from User u where lower(u.username) = lower(:username)")
    Optional<User> findUserByUsername(@Param("username") String username);

    /** Users whose username starts with the prefix, who are not in the group; the caller escapes LIKE wildcards. */
    @Query("""
            select u from User u
            where u.username is not null and lower(u.username) like :prefix escape '!'
              and not exists (select 1 from TripPlanGroupMember member
                              where member.group.id = :groupId and member.user.id = u.id)
            order by lower(u.username)""")
    List<User> findCandidates(@Param("groupId") UUID groupId, @Param("prefix") String prefix, Pageable page);

    @Query("""
            select invite.invitedUser.id from TripPlanGroupDirectInvite invite
            where invite.group.id = :groupId and invite.status = 'PENDING' and invite.expiresAt > :now
              and invite.invitedUser.id in :userIds""")
    List<UUID> findWaitingUserIds(@Param("groupId") UUID groupId, @Param("userIds") List<UUID> userIds,
                                  @Param("now") Instant now);
}
