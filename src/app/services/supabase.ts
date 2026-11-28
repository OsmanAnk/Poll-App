import { Injectable } from '@angular/core';
import { createClient } from '@supabase/supabase-js';

@Injectable({ providedIn: 'root' })
export class Supabase {
    readonly client = createClient(
        'https://lfctqifnqmwfcmtoddty.supabase.co',
        'sb_publishable_6fKOi5yVapFKTCR2SJn9ug_LsFFD5HU',
    );
}
