// Leituras usadas pelas páginas: dentro da mesma visita, cada uma vai ao banco uma vez só.
// Rotas de API e gravações usam DB direto, que nunca devolve dado guardado.
import { cache } from 'react';
import { DB } from './db';

export const getConfig = cache(() => DB.config.get());
export const getCatalog = cache(() => DB.catalog.get());
export const getReviews = cache(() => DB.reviews.get());
