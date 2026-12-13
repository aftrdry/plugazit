-- Community attachments: allow documents and producer files (PDF, text, zip/7z/rar, MIDI, presets/projects)
-- next to images and audio, and raise the per-file cap from 20MB to 50MB.
-- The client maps each allowed extension to one of these Content-Types and never sends executables,
-- scripts or HTML; presets and project files are stored as application/octet-stream and offered as downloads.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/ogg',
      'audio/mp4', 'audio/x-m4a', 'audio/aac', 'audio/webm', 'audio/flac', 'audio/x-flac',
      'audio/midi',
      'application/pdf', 'text/plain',
      'application/zip', 'application/x-7z-compressed', 'application/vnd.rar',
      'application/octet-stream'
    ]
where id = 'community-media';
