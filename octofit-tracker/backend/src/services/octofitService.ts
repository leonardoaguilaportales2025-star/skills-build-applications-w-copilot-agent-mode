import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Invalid activity', 400);
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw httpError('Invalid activity', 400);
  }

  if (!mongoose.Types.ObjectId.isValid(userId) || !mongoose.Types.ObjectId.isValid(teamId)) {
    throw httpError('Invalid user or team ID', 400);
  }

  const [user, team] = await Promise.all([
    User.findById(userId),
    Team.findById(teamId),
  ]);

  if (!user || !team) {
    throw httpError('User or team not found', 404);
  }

  const points = minutes;
  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw httpError('Invalid team', 400);
  }

  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (
    typeof name !== 'string'
    || name.trim().length === 0
    || typeof mascot !== 'string'
    || mascot.trim().length === 0
  ) {
    throw httpError('Team name and mascot are required', 400);
  }

  let memberIds: mongoose.Types.ObjectId[] = [];
  if (members !== undefined) {
    if (!Array.isArray(members)) {
      throw httpError('Team members must be an array', 400);
    }
    if (members.some((member) => typeof member !== 'string' || !mongoose.Types.ObjectId.isValid(member))) {
      throw httpError('Invalid team member ID', 400);
    }
    memberIds = members.map((member) => new mongoose.Types.ObjectId(member));
  }

  if (memberIds.length > 0) {
    const existingMemberCount = await User.countDocuments({ _id: { $in: memberIds } });
    if (existingMemberCount !== memberIds.length) {
      throw httpError('One or more team members were not found', 404);
    }
  }

  return Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    {
      $group: {
        _id: '$team',
        totalPoints: { $sum: '$points' },
      },
    },
  ]);

  const teamIds = totals.map((entry) => entry._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map(
    teams.map((team) => [team._id.toString(), team.name]),
  );

  return totals
    .map((entry) => ({
      teamName: teamNames.get(entry._id.toString()),
      totalPoints: entry.totalPoints,
    }))
    .filter((entry): entry is { teamName: string; totalPoints: number } => Boolean(entry.teamName))
    .sort((left, right) => right.totalPoints - left.totalPoints)
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(userEmail: string) {
  if (typeof userEmail !== 'string' || userEmail.trim().length === 0) {
    throw httpError('Invalid user email', 400);
  }

  const normalizedEmail = decodeURIComponent(userEmail).trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).lean();
  if (!user) {
    throw httpError('User not found', 404);
  }

  const recentActivity = await Activity.findOne({ user: user._id })
    .sort({ occurredAt: -1 })
    .lean();

  const goal = user.fitnessGoal.toLowerCase();
  const recentType = recentActivity?.type?.toLowerCase();
  const preferredFocuses = [goal, recentType].filter(
    (focus): focus is string => typeof focus === 'string' && focus.length > 0,
  );

  const workouts = await Workout.find().lean();
  const workout = preferredFocuses
    .map((focus) => workouts.find((candidate) => candidate.focus.toLowerCase() === focus))
    .find((candidate) => candidate !== undefined)
    ?? workouts[0];

  if (!workout) {
    return [];
  }

  const focus = workout.focus.toLowerCase();
  let reason: string;
  if (recentType && focus === recentType) {
    reason = `Recommended for your recent ${recentType} activity.`;
  } else if (focus === goal) {
    reason = `Recommended for your ${goal} fitness goal${recentType ? ` and recent ${recentType} activity` : ''}.`;
  } else {
    reason = 'Recommended based on your recent activity and fitness goal.';
  }

  return [{ ...workout, reason }];
}

export { User };
