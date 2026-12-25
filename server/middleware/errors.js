export function notFound(req, res) {
  res.status(404).json({ error: 'Not found.' });
}

// Express recognises error middleware by its four parameters, so keep "next".
export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  // Bad JSON and oversized bodies arrive here with a 4xx status.
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'The request could not be read.' });
  }
  // Log the details on the server, and never send them to the browser.
  console.error(`${req.method} ${req.path} failed:`, error.message || error.code);
  return res.status(503).json({ error: 'The leaderboard database is unavailable.' });
}
