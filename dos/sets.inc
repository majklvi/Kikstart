; Saved sets contain the 24 working copies, their weather and their own times.
set_header db 'KKS1',0,0,0,0,WEATHER_IDS
set_buffer equ 100h          ; FS scratch outside races, below the physics tables
set_default dw 5000
            db 'SOUT-----',0
set_backup times 12 db 0
set_dirty db 0
custom db 0
set_drive db 'A:'
set_name db 'KIKSET'
set_digit db '1.'
set_suffix db 'A',0
set_path dw set_name
set_best dd 0
set_valid db 0
set_bad db 0
set_io db 0

; Validate the whole candidate before exposing data to either renderer.
set_read:
    mov dx,[set_path]
    mov ax,3d00h
    int 21h
    jnc .opened
    cmp ax,2
    je .missing
    jmp .io
.opened:
    mov bx,ax
    push ds
    push fs
    pop ds
    mov dx,set_buffer
    mov cx,set_size+1
    mov ah,3fh
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    pop ax
    popf
    jc .read_error
    cmp ax,set_size
    jne .bad
    compare32 set_buffer,'KKS1'
    jne .bad
    compare32 set_buffer+4,0
    je .bad
    mov si,set_buffer
    mov cx,set_size-2
    call checksum_block
    cmp dx,[si]
    jne .bad
    mov si,set_buffer+8
    mov cx,24
.theme:
    lodsb
    cmp al,2
    ja .bad
    loop .theme
    mov bp,24
.track:
    cmp word [si],3130h
    jne .bad
    mov cx,256
.column:
    lodsb
    cmp al,200
    ja .bad
    loop .column
    dec bp
    jnz .track
    mov cx,24
.record:
    lodsw
    cmp ax,5000
    ja .bad
    mov bx,9
.letter:
    lodsb
    call valid_char
    jc .bad
    dec bx
    jnz .letter
    lodsb
    test al,al
    jnz .bad
    loop .record
    pop ds
    clc
    ret
.read_error:
    pop ds
.io:
    mov byte [set_io],1
    jmp .missing
.bad:
    pop ds
    mov byte [set_bad],1
.missing:
    stc
    ret

set_scan:
    store32 set_best,0
    mov byte [set_bad],0
    mov byte [set_io],0
    mov byte [set_valid],'B'
    mov byte [set_suffix],'A'
    call .one
    mov byte [set_suffix],'B'
.one:
    call set_read
    jc .end
    newer fs:set_buffer+4,set_best
    jbe .end
    copy32 set_best,fs:set_buffer+4
    mov al,[set_suffix]
    mov [set_valid],al
.end:
    ret

set_load:
    call set_scan
    compare32 set_best,0
    je .fail
    mov al,[set_valid]
    mov [set_suffix],al
    call set_read
    jc .fail
    mov si,set_buffer
    mov di,set_data
    mov cx,set_size
    push es
    push ds
    push ds
    pop es
    push fs
    pop ds
    rep movsb
    pop ds
    pop es
    mov byte [set_dirty],0
    mov byte [custom],1
    mov byte [ed_available],0
    clc
    ret
.fail:
    stc
    ret

; The user confirmed the slot. Never truncate its latest valid generation.
set_save:
    call set_scan
    cmp byte [set_io],0
    jne .fail
    copy32 set_gen,set_best
    increment32 set_gen
    compare32 set_gen,0
    je .fail
    mov al,[set_valid]
    xor al,3
    mov [set_suffix],al
    mov si,set_data
    mov cx,set_size-2
    call checksum_block
    mov [set_crc],dx
    mov dx,[set_path]
    xor cx,cx
    mov ah,3ch
    int 21h
    jc .fail
    mov bx,ax
    mov dx,set_data
    mov cx,set_size
    mov ah,40h
    int 21h
    pushf
    push ax
    mov ah,3eh
    int 21h
    jc .close_error
    pop ax
    popf
    jc .fail
    cmp ax,set_size
    jne .fail
    call set_read
    jc .fail
    push es
    push ds
    pop es
    mov si,set_buffer
    mov di,set_data
    mov cx,set_size
    fs repe cmpsb
    pop es
    jne .fail
    mov byte [set_dirty],0
    clc
    ret
.close_error:
    pop ax
    popf
.fail:
    stc
    ret

; F6 changes the source of races, including subsequent legs of a series.
race_course:
    cmp byte [custom],0
    je load_course
    mov al,[track]
    mov [ed_index],al
    movzx ax,al
    shl ax,8
    add ax,ed_tracks
    mov [ed_base],ax
    mov byte [ed_cache],255
    jmp ed_compile

set_record_ptr:
    movzx bx,byte [ed_index]
    imul bx,12
    add bx,set_records
    ret
set_reset_record:
    call set_record_ptr
    mov si,bx
    mov di,set_backup
    mov cx,12
    call copy_local
    mov di,bx
    mov si,set_default
    mov cx,12
    call copy_local
    mov byte [set_dirty],1
    ret
set_restore_record:
    call set_record_ptr
    mov di,bx
    mov si,set_backup
    mov cx,12
    call copy_local
    mov byte [set_dirty],1
    ret

set_mode db 0
set_original db 'F6 ORIGINAL',0
set_work db 'F6 CUSTOM',0
set_commands db 'F7 SAVE    F8 LOAD',0
set_changed db 'UNSAVED',0
set_pick_save db 'SAVE CUSTOM SET   1-9   ESC BACK',0
set_pick_load db 'LOAD CUSTOM SET   1-9   ESC BACK',0
set_question db 'CUSTOM SET '
set_number db '1',0
set_write_warn db 'WRITE SLOT - REPLACE DATA IF PRESENT?',0
set_read_warn db 'REPLACE ALL 24 WORKING COURSES?',0
set_quit_warn db 'QUIT WITH UNSAVED CUSTOM CHANGES?',0
set_confirm db 'Y YES     ANY OTHER KEY CANCELS',0
set_saved db 'CUSTOM SET SAVED',0
set_loaded db 'CUSTOM SET LOADED',0
set_recovered db 'DAMAGED COPY - VALID COPY LOADED',0
set_empty db 'NO VALID COPY - NOTHING CHANGED',0
set_failed db 'SAVE FAILED - KEEP PLAYING IN RAM',0
set_back db 'PRESS A KEY',0
set_rec_title db 'CUSTOM RECORDS',0
set_label db 'A  CUSTOM COURSE',0

set_menu:
    mov al,[track]
    add al,'A'
    mov [ed_choice],al
    mov di,83*320+24
    mov si,ed_menu
    mov al,M_WHITE
    call text
    mov di,83*320+192
    mov si,set_original
    cmp byte [custom],0
    je .mode
    mov si,set_work
.mode:
    mov al,M_GOLD
    call text
    mov di,98*320+24
    mov si,set_commands
    mov al,M_PALE
    call text
    cmp byte [set_dirty],0
    je .out
    mov si,set_changed
    mov di,98*320+192
    mov al,M_GOLD
    call text
.out:
    ret

set_dialog:
    mov [set_mode],ah
    call clear_menu
    mov di,92*320+32
    mov si,set_pick_save
    cmp ah,41h
    je .draw
    mov si,set_pick_load
.draw:
    mov al,M_GOLD
    call text
    call present
    call set_key
    cmp al,'1'
    jb .back
    cmp al,'9'
    ja .back
    mov [set_digit],al
    mov [set_number],al
    call clear_menu
    mov di,64*320+112
    mov si,set_question
    mov al,M_CYAN
    call text
    mov si,set_write_warn
    cmp byte [set_mode],41h
    je .ask
    mov si,set_read_warn
.ask:
    call set_ask
    jne .back
    cmp byte [set_mode],41h
    jne .load
    call set_save
    mov si,set_failed
    jc .message
    mov si,set_saved
    jmp .message
.load:
    call set_load
    mov si,set_empty
    jc .message
    mov si,set_loaded
    cmp byte [set_bad],0
    je .message
    mov si,set_recovered
.message:
    call clear_menu
    mov di,92*320+24
    mov al,M_GOLD
    call text
    mov di,126*320+116
    mov si,set_back
    mov al,M_PALE
    call text
    call present
    call set_key
.back:
    ret

set_ask:
    mov di,92*320+12
    mov al,M_GOLD
    call text
    mov di,126*320+36
    mov si,set_confirm
    mov al,M_PALE
    call text
    call present
    call set_key
    and al,0dfh
    cmp al,'Y'
    ret
set_key:
    cmp byte [testmode],10
    je .script
    jmp menu_key
.script:
    mov si,[disk_ptr]
    lodsb
    mov [disk_ptr],si
    ret

; /D uses prepared fixtures only. /D FAT additionally tests the mounted floppy.
disk_ptr dw disk_keys
disk_keys db '1Y ', '1N', '1Y ', '1N', '1Y '
disk_result db 'SETCHECK.BIN',0
disk_flags times 8 db 0
test_set_names:
    store32 set_name,'TSET'
    mov word [set_name+4],'09'
    ret
custom_series:
    call test_set_names
    mov byte [set_digit],'4'
    call set_load
    jc file_error
    store32 series_trace,'USER'
    store32 series_file,'SETS'
    store32 series_file+4,'09.B'
    store32 menu_image,'SETS'
    store32 menu_image+4,'09.V'
    store32 score_image,'TIME'
    store32 score_image+4,'09.V'
    ret
disk_test:
    call test_set_names
    mov byte [custom],1
    mov byte [ed_weather],1
    mov byte [ed_tracks+20],0
    mov byte [ed_tracks+23*256+30],200
    store32 fs:7c5eh,1c001c20h
    mov byte [fs:7c62h],28
    call commit_result
    mov ah,41h
    call set_dialog                 ; first generation with 40.00
    mov al,[set_dirty]
    mov [disk_flags],al
    mov byte [fs:7c5eh],31
    call commit_result
    mov ah,41h
    call set_dialog                 ; decline overwrite
    mov al,[set_dirty]
    mov [disk_flags+1],al
    mov ah,41h
    call set_dialog                 ; confirm 30.00
    mov al,[set_dirty]
    mov [disk_flags+2],al
    mov word [set_records],4242
    mov byte [ed_weather],2
    mov byte [ed_tracks+20],88
    mov byte [custom],0
    mov ah,42h
    call set_dialog                 ; decline load
    mov al,[ed_tracks+20]
    mov [disk_flags+3],al
    mov ah,42h
    call set_dialog                 ; reload latest
    mov al,[custom]
    mov [disk_flags+4],al
    mov dx,disk_result
    call create
    mov [pathhandle],bx
    call .dump
    call race_course
    mov bx,[pathhandle]
    mov dx,initial+470h
    mov cx,700h
    call write
    call set_reset_record
    mov bx,[pathhandle]
    mov dx,set_records
    mov cx,12
    call write
    call set_restore_record
    mov byte [set_digit],'2'
    call set_load                   ; invalid CRC and invalid column with valid CRC
    setc byte [disk_flags+5]
    call .dump
    mov byte [set_digit],'3'
    call set_load                   ; corrupt newest, keep older valid copy
    setc byte [disk_flags+6]
    call .dump
    mov word [set_records],1717
    mov byte [set_dirty],1
    ; DOS ends command lines with CR, compare only the supplied letters.
    cmp word [85h],'FA'
    jne .finish
    cmp byte [87h],'T'
    jne .finish
    mov word [set_path],set_drive
    mov byte [set_digit],'9'
    call set_scan
    compare32 set_best,42
    jne .finish
    call set_save
    setc byte [disk_flags+7]
.finish:
    mov bx,[pathhandle]
    mov dx,disk_flags
    mov cx,8
    call write
    mov dx,set_dirty
    mov cx,1
    call write
    mov dx,records
    mov cx,12
    call write
    mov ah,3eh
    int 21h
    jmp quit
.dump:
    mov bx,[pathhandle]
    mov dx,set_data
    mov cx,set_size
    jmp write
