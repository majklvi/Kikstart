; SI addresses a file name pointer followed by a 32-bit file offset.
; Each read restores exactly one destination bank. No DOS calls while racing.
%include "assets.inc"
handle dw -1
asset_name dw 0
chunk_size dw 0
chunk_out dw 0
defaults_from_maps:
    push es
    push ds
    pop es
    mov si,set_header
    mov di,set_data
    mov cx,32
    rep movsb
    mov di,set_records
    mov bx,24
.record:
    mov si,set_default
    mov cx,12
    rep movsb
    dec bx
    jnz .record
    pop es
    mov si,map0
    mov di,ed_tracks
.next:
    call open_asset
    mov dx,di
    mov cx,256
    call read
    mov cx,256
.check:
    cmp byte [di],200
    ja file_error
    inc di
    loop .check
    add si,6
    cmp si,map0+24*6
    jb .next
    ret
close_asset:
    mov bx,[handle]
    cmp bx,-1
    je .done
    mov ah,3eh
    int 21h
    mov word [handle],-1
.done:
    ret
open_asset:
    mov bx,[handle]
    cmp bx,-1
    je .open
    mov ax,[si]
    cmp ax,[asset_name]
    je .seek
    call close_asset
.open:
    mov dx,[si]
    mov [asset_name],dx
    mov ax,3d00h
    int 21h
    jc file_error
    mov [handle],ax
    mov bx,ax
    xor dx,dx
    xor cx,cx
    mov ax,4202h
    int 21h
    jc file_error
    push di
    mov di,[si]
    cmp ax,[di-4]
    jne file_error
    cmp dx,[di-2]
    jne file_error
    pop di
.seek:
    mov dx,[si+2]
    mov cx,[si+4]
    mov ax,4200h
    int 21h
    jc file_error
    ret

; DS:DX destination, CX bytes. Scratch follows the last 20 terrain rows.
read:
    pusha
    push es
    push ds
    push ds
    pop es
    mov di,dx
    mov bp,cx
.next:
    push cs
    pop ds
    mov bx,[handle]
    mov dx,chunk_size
    mov cx,4
    call .fetch
    mov cx,[chunk_size]
    cmp cx,16512
    ja file_error
    mov ax,[chunk_out]
    test ax,ax
    jz file_error
    cmp ax,16384
    ja file_error
    sub bp,ax
    jc file_error
    mov ax,cs
    add ax,5b90h
    mov ds,ax
    xor dx,dx
    call .fetch
    mov dx,ax
    mov bx,di
    mov ax,[cs:chunk_out]
    add ax,di
    push bp
    mov bp,ax
    xor si,si
.token:
    cmp si,dx
    jae .end
    lodsb
    xor ch,ch
    mov cl,al
    test al,80h
    jnz .match
    inc cx
    mov ax,si
    add ax,cx
    cmp ax,dx
    ja file_error
    call .bounds
    rep movsb
    jmp .token
.match:
    sub cx,125
    call .bounds
    lodsw
    test ax,ax
    jz file_error
    push si
    mov si,di
    sub si,ax
    jc file_error
    cmp si,bx
    jb file_error
    push ds
    push es
    pop ds
    rep movsb
    pop ds
    pop si
    jmp .token
.bounds:
    mov ax,di
    add ax,cx
    jc file_error
    cmp ax,bp
    ja file_error
    ret
.end:
    jne file_error
    cmp di,bp
    jne file_error
    pop bp
    test bp,bp
    jnz .next
    pop ds
    pop es
    popa
    ret
.fetch:
    mov ah,3fh
    int 21h
    jc file_error
    cmp ax,cx
    jne file_error
    ret
