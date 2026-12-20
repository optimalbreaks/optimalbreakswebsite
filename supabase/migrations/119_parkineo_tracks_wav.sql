-- El concurso guarda el archivo original: MP3, WAV o M4A.
-- Un WAV de 15 min a 24 bit / 48 kHz ronda 250 MB. El MP3 sigue en 25 MB (lo corta la API).

update storage.buckets
set
  file_size_limit = 262144000,
  allowed_mime_types = array[
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/wave',
    'audio/vnd.wave',
    'audio/mp4',
    'audio/x-m4a',
    'audio/m4a',
    'audio/aac',
    'application/octet-stream'
  ]::text[]
where id = 'parkineo-tracks';
