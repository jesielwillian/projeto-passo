// Encaminha todas as rotas /api/driver/* para o Express principal.
// Mantém autenticação, validações e regras de negócio centralizadas em server/server.js.
import app from '../../server/server.js';

export default app;
