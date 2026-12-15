// Builds /resume.pdf once, at build time, from the same resume content as the
// Resume tab. The file is served as a static asset like every other page.
import type { APIRoute } from 'astro';
import { resumePdf } from '../lib/resume';

export const prerender = true;

export const GET: APIRoute = () =>
  new Response(resumePdf(), {
    headers: { 'Content-Type': 'application/pdf' },
  });
