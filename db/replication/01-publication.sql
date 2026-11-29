-- Publicación asíncrona del catálogo desde N1 (La Paz).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'catalogo_pub') THEN
    CREATE PUBLICATION catalogo_pub FOR TABLE public.productos_catalogo;
  END IF;
END $$;