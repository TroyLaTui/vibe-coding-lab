import { Role } from '@prisma/client';
import { NextFunction, Request, Response, Router } from 'express';
import { sendError } from '../controllers/attemptController';
import { createUserRateLimiter } from '../middleware/rateLimit';
import { requireAuth } from '../middleware/requireAuth';
import { requireCurrentRole } from '../middleware/requireRole';
import * as service from '../services/assignmentService';
import * as profile from '../services/profileService';
import {
  assignmentSchema, assignmentUpdateSchema, assignmentVersionSchema, classroomSchema, classroomUpdateSchema, joinSchema, profileSchema, startSchema,
} from '../validators/assignmentValidators';

const handle = (action: (userId: string, id: string, req: Request) => Promise<unknown>, status = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      return res.status(status).json(await action(req.user!.id, String(req.params.id ?? ''), req));
    } catch (error) {
      return sendError(error, res, next);
    }
  };

/** Mounted at /api/teacher: every query is scoped to the signed-in teacher. */
export const teacherClassroomRoutes = Router();
for (const path of ['/classrooms', '/assignments']) teacherClassroomRoutes.use(path, requireAuth, requireCurrentRole(Role.TEACHER));
teacherClassroomRoutes.get('/classrooms', handle(user => service.listClassrooms(user)));
teacherClassroomRoutes.post('/classrooms', handle((user, _id, req) => service.createClassroom(user, classroomSchema.parse(req.body).name), 201));
teacherClassroomRoutes.patch('/classrooms/:id', handle((user, id, req) => service.updateClassroom(user, id, classroomUpdateSchema.parse(req.body))));
teacherClassroomRoutes.delete('/classrooms/:id/members/:userId', handle((user, id, req) => service.removeMember(user, id, String(req.params.userId))));
teacherClassroomRoutes.get('/assignments', handle(user => service.listTeacherAssignments(user)));
teacherClassroomRoutes.post('/assignments', handle((user, _id, req) => service.createAssignment(user, assignmentSchema.parse(req.body)), 201));
teacherClassroomRoutes.get('/assignments/:id', handle((user, id) => service.getTeacherAssignment(user, id)));
teacherClassroomRoutes.put('/assignments/:id', handle((user, id, req) => {
  const { version, assignment } = assignmentUpdateSchema.parse(req.body);
  return service.updateAssignment(user, id, version, assignment);
}));
teacherClassroomRoutes.delete('/assignments/:id', handle((user, id) => service.deleteAssignmentDraft(user, id)));
teacherClassroomRoutes.get('/assignments/:id/results', handle((user, id) => service.assignmentResults(user, id)));
teacherClassroomRoutes.post('/assignments/:id/duplicate', handle((user, id) => service.duplicateAssignment(user, id), 201));
teacherClassroomRoutes.post('/assignments/:id/publish', handle((user, id, req) => service.publishAssignment(user, id, assignmentVersionSchema.parse(req.body).version)));
teacherClassroomRoutes.post('/assignments/:id/close', handle((user, id, req) => service.setAssignmentOpen(user, id, assignmentVersionSchema.parse(req.body).version, false)));
teacherClassroomRoutes.post('/assignments/:id/reopen', handle((user, id, req) => service.setAssignmentOpen(user, id, assignmentVersionSchema.parse(req.body).version, true)));

/** Mounted at /api: what a student can see and do, plus the account's own wallet and profile. */
export const classroomRoutes = Router();
const student = [requireAuth, requireCurrentRole(Role.STUDENT)];
classroomRoutes.get('/assignments', student, handle(user => service.listStudentAssignments(user)));
classroomRoutes.get('/assignments/:id', student, handle((user, id) => service.getStudentAssignment(user, id)));
classroomRoutes.post('/assignments/:id/attempts', student, handle((user, id, req) => service.startAssignment(user, id, startSchema.parse(req.body ?? {}))));
classroomRoutes.get('/classes', student, handle(user => service.listMyClasses(user)));
classroomRoutes.post('/classes/join', student, createUserRateLimiter(), handle((user, _id, req) => service.joinClassroom(user, joinSchema.parse(req.body).code)));
classroomRoutes.delete('/classes/:id', student, handle((user, id) => service.leaveClassroom(user, id)));
classroomRoutes.get('/wallet', requireAuth, handle(user => profile.getWallet(user)));
classroomRoutes.get('/profile', requireAuth, handle(user => profile.getProfile(user)));
classroomRoutes.put('/profile', requireAuth, handle((user, _id, req) => profile.updateProfile(user, profileSchema.parse(req.body).displayName)));
